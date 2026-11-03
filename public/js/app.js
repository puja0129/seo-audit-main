/**
 * SiteVerve — AI SEO Audit Platform — Client Application Logic
 * Fixed: real crawl polling, toast system, skeleton loaders, all health tabs,
 *        chat typing indicator, max_depth pass-through, empty states.
 */

let currentAuditId = null;
let currentAuditData = null;
let categoryChartInstance = null;
let pieChartInstance = null;
let lineChartInstance = null;
let pollInterval = null;
let auditPollId = null;   // For new-audit real-time polling
let allPagesCache = [];
let allIssuesCache = [];
let activeAuditMode = 'live';

// ─── Reusable Global Footer Component (SiteVerve) ────────────────────────────
const Footer = {
  getBrandName() {
    return 'SiteVerve';
  },

  getCurrentYear() {
    return new Date().getFullYear();
  },

  getTemplate() {
    const year = this.getCurrentYear();
    const brand = this.getBrandName();
    return `
      <footer class="app-global-footer" role="contentinfo" aria-label="Site Footer">
        <div class="app-global-footer-container">
          <p class="app-global-footer-text">
            &copy; <span class="footer-year">${year}</span> <span class="footer-brand-name">${brand}</span>. All rights reserved.
          </p>
        </div>
      </footer>
    `;
  },

  render(container) {
    if (!container) return;
    container.innerHTML = this.getTemplate();
  },

  init() {
    // Mount into any designated global footer elements across all layouts
    const elements = document.querySelectorAll('global-footer, [data-component="footer"]');
    elements.forEach(el => this.render(el));

    // Ensure all dynamic year spans reflect current date
    const year = this.getCurrentYear();
    document.querySelectorAll('.footer-year').forEach(el => {
      el.textContent = year;
    });

    if (typeof sanitizePublicAttribution === 'function') {
      sanitizePublicAttribution();
    }
  }
};

// Defensive safeguard ensuring developer attributions are never rendered in public UI
function sanitizePublicAttribution() {
  try {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && /developed by puja lakum/i.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue.replace(/developed by puja lakum/gi, '');
      }
    }
  } catch {}
}

// Register custom HTML Web Component so <global-footer> automatically self-populates
if (typeof customElements !== 'undefined' && !customElements.get('global-footer')) {
  customElements.define('global-footer', class extends HTMLElement {
    connectedCallback() {
      Footer.render(this);
    }
  });
}

// Expose globally for shared layouts and programmatic use
window.Footer = Footer;

// ─── Global Theme Manager (Light ☀️ ↔ Dark 🌙) ──────────────────────────────
const ThemeManager = {
  THEME_KEY: 'seo_audit_theme',

  init() {
    let saved = null;
    try {
      saved = localStorage.getItem(this.THEME_KEY);
    } catch (e) {}

    if (!saved) {
      saved = 'light';
    }
    this.apply(saved, false);
  },

  getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  },

  isDark() {
    return this.getCurrentTheme() === 'dark';
  },

  toggle() {
    const next = this.isDark() ? 'light' : 'dark';
    this.apply(next, true);
    return next;
  },

  apply(theme, updateStorage = true) {
    const isDark = theme === 'dark';
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }

    if (updateStorage) {
      try {
        localStorage.setItem(this.THEME_KEY, theme);
      } catch (e) {}
    }

    this.updateUI(isDark);
    this.updateCharts(isDark);
  },

  updateUI(isDark) {
    // 1. Global topbar button
    const globalBtn = document.getElementById('globalThemeToggleBtn');
    const globalText = document.getElementById('globalThemeToggleText');
    if (globalBtn) {
      globalBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      globalBtn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }
    if (globalText) {
      globalText.textContent = isDark ? 'Dark' : 'Light';
    }

    // 2. Mobile appbar button
    const mobileBtn = document.getElementById('mobileThemeToggleBtn');
    if (mobileBtn) {
      mobileBtn.innerHTML = isDark ? '<i class="fa-solid fa-sun" style="color:#F59E0B;"></i>' : '<i class="fa-solid fa-moon"></i>';
      mobileBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      mobileBtn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }

    // 3. Auth page toggle
    const authBtn = document.getElementById('authThemeToggleBtn');
    const authText = document.getElementById('authThemeToggleText');
    if (authBtn) {
      authBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      authBtn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }
    if (authText) {
      authText.textContent = isDark ? 'Dark' : 'Light';
    }

    // 4. Settings View controls
    const badge = document.getElementById('settingsThemeCurrentBadge');
    if (badge) {
      badge.textContent = isDark ? 'Active: Dark Mode' : 'Active: Light Mode';
    }
    const btnLight = document.getElementById('settingsThemeBtnLight');
    const btnDark = document.getElementById('settingsThemeBtnDark');
    if (btnLight && btnDark) {
      if (isDark) {
        btnLight.className = 'btn btn-sm btn-outline-secondary';
        btnDark.className = 'btn btn-sm btn-primary';
      } else {
        btnLight.className = 'btn btn-sm btn-primary';
        btnDark.className = 'btn btn-sm btn-outline-secondary';
      }
    }
  },

  updateCharts(isDark) {
    try {
      if (currentAuditData) {
        if (typeof renderCategoryChart === 'function') renderCategoryChart(currentAuditData);
        if (typeof renderIssuePieChart === 'function') renderIssuePieChart(currentAuditData.issuesCount || {});
        if (typeof renderSignalTrendLineChart === 'function') renderSignalTrendLineChart(currentAuditData);
      }
    } catch (e) {
      console.warn('[ThemeManager] chart refresh error:', e);
    }
  }
};

function isDarkMode() {
  return ThemeManager.isDark();
}

window.ThemeManager = ThemeManager;
window.toggleTheme = function() {
  return ThemeManager.toggle();
};
window.applyTheme = function(theme) {
  return ThemeManager.apply(theme, true);
};

// ─── Authentication State & Helpers ──────────────────────────────────────────
let currentUser = null;
let authToken = localStorage.getItem('seo_auth_token') || null;
let pendingAuthAction = null;

// Global fetch interceptor: automatically attaches auth token & credentials to all /api/ requests
const _originalFetch = window.fetch;
window.fetch = function(input, init = {}) {
  init = init || {};
  init.credentials = init.credentials || 'include';
  let url = '';
  if (typeof input === 'string') {
    url = input;
  } else if (input && typeof input.url === 'string') {
    url = input.url;
  }
  const isApi = url.startsWith('/api/') || url.includes('/api/');
  if (authToken && isApi) {
    init.headers = init.headers || {};
    if (init.headers instanceof Headers) {
      if (!init.headers.has('Authorization')) {
        init.headers.set('Authorization', `Bearer ${authToken}`);
      }
    } else if (Array.isArray(init.headers)) {
      if (!init.headers.some(([k]) => k.toLowerCase() === 'authorization')) {
        init.headers.push(['Authorization', `Bearer ${authToken}`]);
      }
    } else {
      if (!init.headers['Authorization'] && !init.headers['authorization']) {
        init.headers['Authorization'] = `Bearer ${authToken}`;
      }
    }
  }
  return _originalFetch.call(this, input, init);
};

function getAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

function formatSafeDate(ts) {
  if (!ts) return 'Just now';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function showAuthPage(tab = 'login') {
  const authPageView = document.getElementById('authPageView');
  const mainAppView = document.getElementById('mainAppView');
  if (authPageView) authPageView.style.display = 'flex';
  if (mainAppView) mainAppView.style.display = 'none';
  switchAuthPageTab(tab);
}

function showMainApp() {
  const authPageView = document.getElementById('authPageView');
  const mainAppView = document.getElementById('mainAppView');
  if (authPageView) authPageView.style.display = 'none';
  if (mainAppView) mainAppView.style.display = 'flex';
}

function switchAuthPageTab(tab) {
  const loginForm = document.getElementById('authPageLoginForm');
  const regForm = document.getElementById('authPageRegisterForm');
  const tabLogin = document.getElementById('tabBtnLogin');
  const tabReg = document.getElementById('tabBtnRegister');
  const alertBox = document.getElementById('authPageAlert');

  if (alertBox) alertBox.style.display = 'none';

  if (tab === 'login') {
    if (loginForm) loginForm.style.display = 'block';
    if (regForm) regForm.style.display = 'none';
    tabLogin?.classList.add('active');
    tabReg?.classList.remove('active');
  } else {
    if (loginForm) loginForm.style.display = 'none';
    if (regForm) regForm.style.display = 'block';
    tabLogin?.classList.remove('active');
    tabReg?.classList.add('active');
  }
}

// ─── SweetAlert2 Interactive Dialogs & Notification Wrappers ─────────────────

function showSwalAlert({ title, text, html, icon = 'info', confirmButtonText = 'OK', timer = null }) {
  if (typeof Swal !== 'undefined') {
    return Swal.fire({
      title: title || (icon === 'error' ? 'Validation Error' : icon === 'success' ? 'Success' : icon === 'warning' ? 'Warning' : 'Notice'),
      text: text,
      html: html,
      icon: icon,
      showCancelButton: false,
      confirmButtonText: confirmButtonText,
      timer: timer,
      timerProgressBar: !!timer,
      customClass: {
        popup: 'seo-swal-popup',
        title: 'seo-swal-title',
        htmlContainer: 'seo-swal-html',
        confirmButton: 'btn btn-primary seo-swal-btn',
        cancelButton: 'btn btn-secondary seo-swal-btn'
      },
      buttonsStyling: false
    });
  } else {
    alert((title ? title + ': ' : '') + (text || ''));
    return Promise.resolve({ isConfirmed: true });
  }
}

function showSwalToast(message, icon = 'info', timer = 3500) {
  if (typeof Swal !== 'undefined') {
    const Toast = Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: timer,
      timerProgressBar: true,
      didOpen: (toast) => {
        toast.onmouseenter = Swal.stopTimer;
        toast.onmouseleave = Swal.resumeTimer;
      },
      customClass: {
        popup: 'seo-swal-toast'
      }
    });
    return Toast.fire({
      icon: icon,
      title: message
    });
  } else {
    showToast(message, icon);
  }
}

function showSwalConfirm({ title, text, html, icon = 'warning', confirmButtonText = 'Yes, Proceed', cancelButtonText = 'Cancel' }) {
  if (typeof Swal !== 'undefined') {
    return Swal.fire({
      title: title || 'Are you sure?',
      text: text,
      html: html,
      icon: icon,
      showCancelButton: true,
      confirmButtonText: confirmButtonText,
      cancelButtonText: cancelButtonText,
      reverseButtons: true,
      focusCancel: true,
      customClass: {
        popup: 'seo-swal-popup',
        title: 'seo-swal-title',
        htmlContainer: 'seo-swal-html',
        confirmButton: 'btn btn-primary seo-swal-btn',
        cancelButton: 'btn btn-secondary seo-swal-btn'
      },
      buttonsStyling: false
    });
  } else {
    const res = confirm((title ? title + '\n\n' : '') + (text || ''));
    return Promise.resolve({ isConfirmed: res });
  }
}

function highlightInvalidInput(elOrId, message) {
  const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
  if (!el) return;
  el.classList.add('input-error-highlight');
  try {
    el.focus();
  } catch (e) {}
  const removeHandler = () => {
    el.classList.remove('input-error-highlight');
    el.removeEventListener('input', removeHandler);
    el.removeEventListener('change', removeHandler);
  };
  el.addEventListener('input', removeHandler);
  el.addEventListener('change', removeHandler);
}

function showSwalForgotPassword() {
  if (typeof Swal !== 'undefined') {
    Swal.fire({
      title: 'Password Recovery',
      html: `
        <div style="text-align: left; font-size: 0.88rem; line-height: 1.55; color: var(--secondary, #334155);">
          <p style="margin-bottom: 0.75rem;">To securely reset your account password, enter your registered email address below or contact your system administrator.</p>
          <div style="margin-top: 0.5rem;">
            <label style="font-weight: 600; font-size: 0.8rem; display: block; margin-bottom: 0.25rem;">Account Email Address:</label>
            <input type="email" id="swalForgotEmail" class="form-control" placeholder="name@company.com" style="width: 100%;">
          </div>
        </div>
      `,
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: '<i class="fa-solid fa-paper-plane"></i> Send Recovery Link',
      cancelButtonText: 'Cancel',
      customClass: {
        popup: 'seo-swal-popup',
        title: 'seo-swal-title',
        htmlContainer: 'seo-swal-html',
        confirmButton: 'btn btn-primary seo-swal-btn',
        cancelButton: 'btn btn-secondary seo-swal-btn'
      },
      buttonsStyling: false,
      preConfirm: () => {
        const email = document.getElementById('swalForgotEmail')?.value?.trim();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          Swal.showValidationMessage('Please enter a valid email address.');
          return false;
        }
        return email;
      }
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        showSwalAlert({
          title: 'Recovery Email Sent',
          text: `A password reset link has been dispatched to ${result.value}. Please check your inbox and follow the instructions.`,
          icon: 'success'
        });
      }
    });
  } else {
    alert('Password Recovery: Please contact your system administrator.');
  }
}

function showSwalTerms() {
  showSwalAlert({
    title: 'Terms of Service',
    html: `
      <div style="text-align: left; font-size: 0.86rem; line-height: 1.5; color: var(--secondary, #334155); max-height: 280px; overflow-y: auto; padding-right: 0.5rem;">
        <h4 style="font-size: 0.95rem; color: var(--text-dark, #0F172A); margin-bottom: 0.35rem;">1. Service Overview</h4>
        <p style="margin-bottom: 0.75rem;">SEO Audit AI provides automated crawling, technical diagnostics, and AI-driven SEO recommendations for public and development websites.</p>
        <h4 style="font-size: 0.95rem; color: var(--text-dark, #0F172A); margin-bottom: 0.35rem;">2. Audit Quotas & Device Binding</h4>
        <p style="margin-bottom: 0.75rem;">Standard user accounts include <strong>1 Free Comprehensive SEO Audit</strong> with complete strategy generation and PDF downloads. Accounts are bound to a single authorized device.</p>
        <h4 style="font-size: 0.95rem; color: var(--text-dark, #0F172A); margin-bottom: 0.35rem;">3. Fair Use & Authorization</h4>
        <p style="margin-bottom: 0.75rem;">You agree to only crawl domains you own or have explicit authorization to inspect. Crawlers comply with robots.txt and safe concurrency limits.</p>
      </div>
    `,
    icon: 'info',
    confirmButtonText: 'I Understand'
  });
}

function showSwalPrivacy() {
  showSwalAlert({
    title: 'Privacy Policy',
    html: `
      <div style="text-align: left; font-size: 0.86rem; line-height: 1.5; color: var(--secondary, #334155); max-height: 280px; overflow-y: auto; padding-right: 0.5rem;">
        <h4 style="font-size: 0.95rem; color: var(--text-dark, #0F172A); margin-bottom: 0.35rem;">1. Data Isolation & Security</h4>
        <p style="margin-bottom: 0.75rem;">Your account information, crawled pages, and generated AI strategies are isolated and never shared with third-party advertisers.</p>
        <h4 style="font-size: 0.95rem; color: var(--text-dark, #0F172A); margin-bottom: 0.35rem;">2. Device Tokens & Authentication</h4>
        <p style="margin-bottom: 0.75rem;">We use secure, HttpOnly cryptographically signed tokens to authenticate requests and enforce single-device security protection.</p>
        <h4 style="font-size: 0.95rem; color: var(--text-dark, #0F172A); margin-bottom: 0.35rem;">3. Data Retention</h4>
        <p style="margin-bottom: 0.75rem;">Audit history can be deleted by the user or administrator at any time, which permanently purges all associated crawl records.</p>
      </div>
    `,
    icon: 'info',
    confirmButtonText: 'Understood'
  });
}

// ─── Centralized Form Validators ─────────────────────────────────────────────

function validateLoginForm({ usernameOrEmail, password }, inputIds = {}) {
  const userInput = (usernameOrEmail || '').trim();
  const pwd = password || '';

  if (!userInput) {
    if (inputIds.username) highlightInvalidInput(inputIds.username);
    showSwalAlert({
      title: 'Username or Email Required',
      text: 'Please enter your registered username or email address to sign in.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Please enter your username or email address.' };
  }

  if (userInput.length < 3) {
    if (inputIds.username) highlightInvalidInput(inputIds.username);
    showSwalAlert({
      title: 'Invalid Username / Email',
      text: 'Username or email address must be at least 3 characters long.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Username/email must be at least 3 characters.' };
  }

  if (!pwd) {
    if (inputIds.password) highlightInvalidInput(inputIds.password);
    showSwalAlert({
      title: 'Password Required',
      text: 'Please enter your account password.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Please enter your password.' };
  }

  if (pwd.length < 6) {
    if (inputIds.password) highlightInvalidInput(inputIds.password);
    showSwalAlert({
      title: 'Password Too Short',
      text: 'Password must be at least 6 characters long.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Password must be at least 6 characters.' };
  }

  return { isValid: true };
}

function validateRegisterForm({ fullName, username, phone, email, password, confirmPassword, termsCheck }, inputIds = {}) {
  const userVal = (username || '').trim();
  const phoneVal = (phone || '').trim();
  const emailVal = (email || '').trim();
  const pwd = password || '';
  const confirmPwd = confirmPassword || '';

  if (!userVal) {
    if (inputIds.username) highlightInvalidInput(inputIds.username);
    showSwalAlert({
      title: 'Username Required',
      text: 'Please choose a username for your account (3–30 characters).',
      icon: 'warning'
    });
    return { isValid: false, error: 'Username is required.' };
  }

  if (userVal.length < 3 || userVal.length > 30) {
    if (inputIds.username) highlightInvalidInput(inputIds.username);
    showSwalAlert({
      title: 'Invalid Username Length',
      text: 'Username must be between 3 and 30 characters long.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Username must be 3–30 characters.' };
  }

  if (!/^[a-zA-Z0-9_.\-]+$/.test(userVal)) {
    if (inputIds.username) highlightInvalidInput(inputIds.username);
    showSwalAlert({
      title: 'Invalid Username Format',
      text: 'Username may only contain letters, numbers, underscores (_), dots (.), or hyphens (-).',
      icon: 'warning'
    });
    return { isValid: false, error: 'Username contains invalid characters.' };
  }

  if (!phoneVal) {
    if (inputIds.phone) highlightInvalidInput(inputIds.phone);
    showSwalAlert({
      title: 'Mobile Phone Required',
      text: 'Please enter your mobile phone number. It must be unique per account.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Phone number is required.' };
  }

  const cleanDigits = phoneVal.replace(/[^0-9]/g, '');
  if (cleanDigits.length < 7 || cleanDigits.length > 15 || !/^\+?[0-9\s\-()]{7,20}$/.test(phoneVal)) {
    if (inputIds.phone) highlightInvalidInput(inputIds.phone);
    showSwalAlert({
      title: 'Invalid Phone Number',
      text: 'Please enter a valid phone number with 7 to 15 digits (e.g. +1 234 567 8900 or 9876543210).',
      icon: 'warning'
    });
    return { isValid: false, error: 'Invalid phone number format.' };
  }

  if (!emailVal) {
    if (inputIds.email) highlightInvalidInput(inputIds.email);
    showSwalAlert({
      title: 'Email Address Required',
      text: 'Please provide a valid email address for account verification and report notifications.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Email address is required.' };
  }

  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(emailVal)) {
    if (inputIds.email) highlightInvalidInput(inputIds.email);
    showSwalAlert({
      title: 'Invalid Email Format',
      text: 'Please enter a valid email address (e.g. name@company.com).',
      icon: 'warning'
    });
    return { isValid: false, error: 'Invalid email address format.' };
  }

  if (!pwd) {
    if (inputIds.password) highlightInvalidInput(inputIds.password);
    showSwalAlert({
      title: 'Password Required',
      text: 'Please create a secure password for your account.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Password is required.' };
  }

  if (pwd.length < 8) {
    if (inputIds.password) highlightInvalidInput(inputIds.password);
    showSwalAlert({
      title: 'Password Too Short',
      text: 'Password must be at least 8 characters long for account security.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Password must be at least 8 characters long.' };
  }

  if (!confirmPwd) {
    if (inputIds.confirmPassword) highlightInvalidInput(inputIds.confirmPassword);
    showSwalAlert({
      title: 'Please Confirm Password',
      text: 'Please re-enter your password in the confirm field.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Please confirm your password.' };
  }

  if (pwd !== confirmPwd) {
    if (inputIds.confirmPassword) highlightInvalidInput(inputIds.confirmPassword);
    showSwalAlert({
      title: 'Passwords Do Not Match',
      text: 'The confirmation password does not match the chosen password. Please re-enter.',
      icon: 'error'
    });
    return { isValid: false, error: 'Passwords do not match.' };
  }

  if (termsCheck === false) {
    if (inputIds.terms) highlightInvalidInput(inputIds.terms);
    showSwalAlert({
      title: 'Terms & Privacy Agreement Required',
      text: 'You must agree to the Terms of Service and Privacy Policy to create an account.',
      icon: 'warning'
    });
    return { isValid: false, error: 'Terms of service agreement is required.' };
  }

  return { isValid: true };
}

function validateAuditUrl(url, mode = 'live', inputId = null) {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    if (inputId) highlightInvalidInput(inputId);
    showSwalAlert({
      title: 'Website URL Required',
      text: 'Please enter a website domain or URL to audit (e.g. example.com or https://example.com).',
      icon: 'warning'
    });
    return { isValid: false, error: 'Please enter a website URL.' };
  }

  const domainPattern = /^(https?:\/\/)?([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(:\d+)?(\/.*)?$/i;
  const localhostPattern = /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/.*)?$/i;

  const isDomain = domainPattern.test(trimmed);
  const isLocalhost = localhostPattern.test(trimmed);

  if (!isDomain && !isLocalhost) {
    if (inputId) highlightInvalidInput(inputId);
    showSwalAlert({
      title: 'Invalid URL Format',
      text: 'Please enter a valid website address (e.g. "example.com", "https://mysite.com", or "localhost:3000").',
      icon: 'warning'
    });
    return { isValid: false, error: 'Invalid URL format.' };
  }

  if (mode === 'live' && isLocalhost) {
    if (inputId) highlightInvalidInput(inputId);
    showSwalAlert({
      title: 'Switch to Local Dev Mode',
      text: 'You entered a localhost/development URL while in Live Website mode. Please toggle the environment switch to "Local Dev Server" mode.',
      icon: 'info'
    });
    return { isValid: false, error: 'Localhost requires Local Dev Server mode.' };
  }

  return { isValid: true, url: trimmed };
}

function showAuthAlert(message, type = 'error') {
  const alertBox = document.getElementById('authPageAlert');
  const msgEl = document.getElementById('authAlertMessage');
  const iconEl = document.getElementById('authAlertIcon');
  if (alertBox && msgEl) {
    alertBox.className = `auth-alert ${type}`;
    msgEl.textContent = message;
    if (iconEl) {
      iconEl.className = type === 'error' ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle-check';
    }
    alertBox.style.display = 'flex';
  }
}

function togglePasswordVisibility(inputId, eyeIconId) {
  const input = document.getElementById(inputId);
  const icon = document.getElementById(eyeIconId);
  if (!input || !icon) return;

  if (input.type === 'password') {
    input.type = 'text';
    icon.classList.remove('fa-eye');
    icon.classList.add('fa-eye-slash');
  } else {
    input.type = 'password';
    icon.classList.remove('fa-eye-slash');
    icon.classList.add('fa-eye');
  }
}

async function handleAuthPageLogin(event) {
  event.preventDefault();
  const inputVal = document.getElementById('authPageLoginInput')?.value?.trim();
  const password = document.getElementById('authPageLoginPassword')?.value;
  const btn = document.getElementById('authPageLoginBtn');

  const validation = validateLoginForm(
    { usernameOrEmail: inputVal, password },
    { username: 'authPageLoginInput', password: 'authPageLoginPassword' }
  );
  if (!validation.isValid) {
    showAuthAlert(validation.error, 'error');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Signing In...</span>';
  }

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernameOrEmail: inputVal, password }),
      credentials: 'include'
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      const errMsg = data.error || 'Authentication failed. Please check credentials.';
      showAuthAlert(errMsg, 'error');
      if (data.deviceBlocked) {
        showSwalAlert({
          title: 'Device Authorization Lock',
          text: 'This account is currently linked to another device. For security reasons, concurrent sessions across different devices are restricted.',
          icon: 'warning'
        });
      } else {
        showSwalAlert({
          title: 'Sign In Failed',
          text: errMsg,
          icon: 'error'
        });
      }
      return;
    }

    authToken = data.token;
    localStorage.setItem('seo_auth_token', data.token);
    currentUser = data.user;

    await checkAuthStatus();
    showSwalToast(`Welcome back, ${data.user.fullName || data.user.username}!`, 'success');
  } catch (err) {
    const errMsg = 'Network error during sign in: ' + err.message;
    showAuthAlert(errMsg, 'error');
    showSwalAlert({
      title: 'Connection Error',
      text: errMsg,
      icon: 'error'
    });
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> <span>Sign In to Platform</span>';
    }
  }
}

async function handleAuthPageRegister(event) {
  event.preventDefault();
  const fullName = document.getElementById('authPageRegName')?.value?.trim();
  const username = document.getElementById('authPageRegUsername')?.value?.trim();
  const phone = document.getElementById('authPageRegPhone')?.value?.trim();
  const email = document.getElementById('authPageRegEmail')?.value?.trim();
  const password = document.getElementById('authPageRegPassword')?.value;
  const confirmPassword = document.getElementById('authPageRegConfirm')?.value;
  const termsCheck = document.getElementById('authPageTermsCheck')?.checked;
  const btn = document.getElementById('authPageRegBtn');

  const validation = validateRegisterForm(
    { fullName, username, phone, email, password, confirmPassword, termsCheck },
    {
      username: 'authPageRegUsername',
      phone: 'authPageRegPhone',
      email: 'authPageRegEmail',
      password: 'authPageRegPassword',
      confirmPassword: 'authPageRegConfirm',
      terms: 'authPageTermsCheck'
    }
  );
  if (!validation.isValid) {
    showAuthAlert(validation.error, 'error');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Creating Account...</span>';
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        username,
        phone,
        email,
        password,
        confirmPassword
      }),
      credentials: 'include'
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      const errMsg = data.error || 'Registration failed. Please check your details.';
      showAuthAlert(errMsg, 'error');
      showSwalAlert({
        title: 'Registration Error',
        text: errMsg,
        icon: 'error'
      });
      return;
    }

    authToken = data.token;
    localStorage.setItem('seo_auth_token', data.token);
    currentUser = data.user;

    await checkAuthStatus();
    showSwalAlert({
      title: 'Account Created Successfully!',
      html: `Welcome to <strong>SiteVerve</strong>, <strong>${escapeHtml(data.user.fullName || data.user.username)}</strong>!<br><br>Your account includes <strong>1 Free Comprehensive SEO Audit</strong> with AI Strategy & PDF Report.`,
      icon: 'success',
      confirmButtonText: 'Enter Dashboard'
    });
  } catch (err) {
    const errMsg = 'Network error during registration: ' + err.message;
    showAuthAlert(errMsg, 'error');
    showSwalAlert({
      title: 'Connection Error',
      text: errMsg,
      icon: 'error'
    });
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> <span>Create Free Account</span>';
    }
  }
}

async function handleLogout() {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
  } catch (e) {
    console.warn('Logout API warning:', e);
  }

  localStorage.removeItem('seo_auth_token');
  authToken = null;
  currentUser = null;
  currentAuditId = null;
  currentAuditData = null;

  showToast('You have been signed out successfully.', 'info');
  showAuthPage('login');
}

async function checkAuthStatus() {
  const userMenu = document.getElementById('authUserMenu');
  const userEmailEl = document.getElementById('authUserEmail');
  const userRoleBadge = document.getElementById('authUserRoleBadge');
  const adminNavItem = document.getElementById('adminNavItem');
  const sbGuest = document.getElementById('sidebarGuestMenu');
  const sbUser = document.getElementById('sidebarUserMenu');
  const sbUserEmail = document.getElementById('sidebarUserEmail');

  if (!authToken) {
    currentUser = null;
    if (userMenu) userMenu.style.display = 'none';
    if (adminNavItem) adminNavItem.style.display = 'none';
    if (sbGuest) sbGuest.style.display = 'flex';
    if (sbUser) sbUser.style.display = 'none';
    updateAuditStatusBanner(null, null);
    showAuthPage('login');
    return;
  }

  try {
    const res = await fetch('/api/auth/me', {
      headers: { 'Authorization': `Bearer ${authToken}` },
      credentials: 'include'
    });
    const data = await res.json();
    if (data.success && data.authenticated && data.user) {
      currentUser = data.user;
      showMainApp();

      if (userMenu) userMenu.style.display = 'flex';
      if (userEmailEl) userEmailEl.textContent = data.user.username || data.user.email;
      if (sbGuest) sbGuest.style.display = 'none';
      if (sbUser) sbUser.style.display = 'flex';
      if (sbUserEmail) sbUserEmail.textContent = data.user.username || data.user.email;

      // Role Badges & Navigation Control
      if (userRoleBadge) {
        if (data.user.role === 'admin') {
          userRoleBadge.textContent = 'ADMIN';
          userRoleBadge.className = 'role-badge role-admin';
        } else {
          userRoleBadge.textContent = 'USER';
          userRoleBadge.className = 'role-badge role-user';
        }
      }

      // Show admin nav only for admins
      if (adminNavItem) adminNavItem.style.display = data.user.role === 'admin' ? 'flex' : 'none';

      // Update audit status banner
      updateAuditStatusBanner(data.user.auditStatus, data.deviceStatus);

      // SiteVerve: Sync role body class and report controls
      syncReportRoleUI();

      // Route based on role
      const currentActiveView = document.querySelector('.view-section:not([style*="display: none"])')?.id?.replace('view-', '') || '';
      if (data.user.role === 'admin') {
        if (!currentActiveView || currentActiveView === 'dashboard') {
          navigate('admin');
        }
      } else {
        if (currentActiveView === 'admin' || !currentActiveView) {
          navigate('dashboard');
        }
        loadAudits();
      }
    } else {
      localStorage.removeItem('seo_auth_token');
      authToken = null;
      currentUser = null;
      currentAuditId = null;
      currentAuditData = null;
      syncReportRoleUI();
      showAuthPage('login');
    }
  } catch (e) {
    console.warn('Auth status check error:', e);
    showAuthPage('login');
  }
}

/**
 * Update the audit status banner on the dashboard based on user audit state.
 */
function updateAuditStatusBanner(auditStatus, deviceStatus) {
  const banner = document.getElementById('auditStatusBanner');
  const available = document.getElementById('auditStatusAvailable');
  const locked = document.getElementById('auditStatusLocked');
  const deviceBlocked = document.getElementById('auditStatusDeviceBlocked');
  const submitBtn = document.getElementById('quickAuditSubmitBtn');

  if (!banner) return;

  // Hide all state panels first
  if (available) available.style.display = 'none';
  if (locked) locked.style.display = 'none';
  if (deviceBlocked) deviceBlocked.style.display = 'none';

  if (!auditStatus) {
    // Not logged in — hide banner
    banner.style.display = 'none';
    if (submitBtn) { submitBtn.disabled = false; submitBtn.title = ''; }
    return;
  }

  banner.style.display = 'block';

  // Administrator Account: always available and unlimited
  if (currentUser && currentUser.role === 'admin') {
    if (available) {
      available.style.display = 'flex';
      const badge = available.querySelector('span');
      if (badge) badge.textContent = 'ADMIN: UNLIMITED AUDITS';
      const text = available.querySelector('div div:last-child');
      if (text) text.innerHTML = 'You are signed in as an <strong>Administrator</strong>. You have unlimited audits, searches, and report downloads.';
    }
    if (submitBtn) { submitBtn.disabled = false; submitBtn.title = ''; }
    return;
  }

  if (deviceStatus === 'unauthorized' || deviceStatus === 'unregistered') {
    // Device mismatch warning
    if (deviceBlocked) deviceBlocked.style.display = 'flex';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.title = 'Device not authorized for this account'; }
    return;
  }

  if (auditStatus === 'locked') {
    if (locked) locked.style.display = 'block';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.title = 'Your one-time SEO audit has already been used'; }
  } else {
    if (available) available.style.display = 'flex';
    if (submitBtn) { submitBtn.disabled = false; submitBtn.title = ''; }
  }
}

function openAuthModal(tab = 'login', onAuthenticated = null) {
  pendingAuthAction = onAuthenticated;
  const modal = document.getElementById('authModal');
  if (!modal) return;
  switchAuthTab(tab);
  modal.style.display = 'flex';
  modal.classList.add('show');
}

function closeAuthModal() {
  const modal = document.getElementById('authModal');
  if (modal) {
    modal.classList.remove('show');
    modal.style.display = 'none';
  }
  const loginErr = document.getElementById('loginError');
  const regErr = document.getElementById('registerError');
  const notice = document.getElementById('authNoticeBanner');
  if (loginErr) loginErr.style.display = 'none';
  if (regErr) regErr.style.display = 'none';
  if (notice) notice.style.display = 'none';
}

function switchAuthTab(tab) {
  const loginTab = document.getElementById('authTabLogin');
  const regTab = document.getElementById('authTabRegister');
  const loginForm = document.getElementById('loginForm');
  const regForm = document.getElementById('registerForm');
  const modalTitle = document.getElementById('authModalTitle');

  if (tab === 'register') {
    if (loginTab) {
      loginTab.style.borderBottom = 'none';
      loginTab.style.color = 'var(--secondary)';
      loginTab.style.fontWeight = '600';
    }
    if (regTab) {
      regTab.style.borderBottom = '2px solid var(--primary)';
      regTab.style.color = 'var(--primary)';
      regTab.style.fontWeight = '700';
    }
    if (loginForm) loginForm.style.display = 'none';
    if (regForm) regForm.style.display = 'block';
    if (modalTitle) modalTitle.textContent = 'Create Free Account';
  } else {
    if (regTab) {
      regTab.style.borderBottom = 'none';
      regTab.style.color = 'var(--secondary)';
      regTab.style.fontWeight = '600';
    }
    if (loginTab) {
      loginTab.style.borderBottom = '2px solid var(--primary)';
      loginTab.style.color = 'var(--primary)';
      loginTab.style.fontWeight = '700';
    }
    if (regForm) regForm.style.display = 'none';
    if (loginForm) loginForm.style.display = 'block';
    if (modalTitle) modalTitle.textContent = 'Sign In to Your Account';
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const usernameOrEmail = document.getElementById('loginUsernameOrEmail')?.value?.trim()
    || document.getElementById('loginEmail')?.value?.trim();
  const password = document.getElementById('loginPassword')?.value;
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginSubmitBtn');
  if (errEl) errEl.style.display = 'none';

  const validation = validateLoginForm(
    { usernameOrEmail, password },
    { username: 'loginUsernameOrEmail', password: 'loginPassword' }
  );
  if (!validation.isValid) {
    if (errEl) {
      errEl.textContent = validation.error;
      errEl.style.display = 'block';
    }
    return;
  }

  const origText = btn ? btn.innerHTML : '';
  if (btn) { btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing in...'; btn.disabled = true; }

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // required for HttpOnly cookie
      body: JSON.stringify({ usernameOrEmail, password })
    });
    const data = await res.json();
    if (data.success && data.token) {
      authToken = data.token;
      localStorage.setItem('seo_auth_token', authToken);
      currentUser = data.user;
      closeAuthModal();
      await checkAuthStatus();
      await loadAudits();
      showSwalToast(`Welcome back, ${data.user.fullName || data.user.username || data.user.email}!`, 'success');
      if (typeof pendingAuthAction === 'function') {
        const action = pendingAuthAction;
        pendingAuthAction = null;
        action();
      }
    } else if (data.deviceBlocked) {
      const lockMsg = data.error || 'This account is linked to another device.';
      if (errEl) {
        errEl.innerHTML = '<i class="fa-solid fa-shield-halved" style="color:#F59E0B"></i> ' + lockMsg;
        errEl.style.display = 'block';
      }
      showSwalAlert({
        title: 'Device Authorization Lock',
        text: lockMsg,
        icon: 'warning'
      });
    } else {
      const errMsg = data.error || 'Invalid credentials. Please verify your username and password.';
      if (errEl) {
        errEl.textContent = errMsg;
        errEl.style.display = 'block';
      }
      showSwalAlert({
        title: 'Sign In Failed',
        text: errMsg,
        icon: 'error'
      });
    }
  } catch (err) {
    const errMsg = 'Network error: ' + err.message;
    if (errEl) {
      errEl.textContent = errMsg;
      errEl.style.display = 'block';
    }
    showSwalAlert({
      title: 'Connection Error',
      text: errMsg,
      icon: 'error'
    });
  } finally {
    if (btn) { btn.innerHTML = origText; btn.disabled = false; }
  }
}

async function handleRegisterSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('registerUsername')?.value?.trim();
  const phone = document.getElementById('registerPhone')?.value?.trim();
  const fullName = document.getElementById('registerName')?.value?.trim();
  const email = document.getElementById('registerEmail')?.value?.trim();
  const password = document.getElementById('registerPassword')?.value;
  const confirmPassword = document.getElementById('registerConfirmPassword')?.value;
  const errEl = document.getElementById('registerError');
  const btn = document.getElementById('registerSubmitBtn');
  if (errEl) errEl.style.display = 'none';

  const validation = validateRegisterForm(
    { fullName, username, phone, email, password, confirmPassword },
    {
      username: 'registerUsername',
      phone: 'registerPhone',
      email: 'registerEmail',
      password: 'registerPassword',
      confirmPassword: 'registerConfirmPassword'
    }
  );
  if (!validation.isValid) {
    if (errEl) {
      errEl.textContent = validation.error;
      errEl.style.display = 'block';
    }
    return;
  }

  const origText = btn ? btn.innerHTML : '';
  if (btn) { btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating account...'; btn.disabled = true; }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // required for HttpOnly cookie
      body: JSON.stringify({ username, phone, email, password, confirmPassword, fullName })
    });
    const data = await res.json();
    if (data.success && data.token) {
      authToken = data.token;
      localStorage.setItem('seo_auth_token', authToken);
      currentUser = data.user;
      closeAuthModal();
      await checkAuthStatus();
      await loadAudits();
      showSwalAlert({
        title: 'Account Created Successfully!',
        html: `Welcome to <strong>SiteVerve</strong>, <strong>${escapeHtml(data.user.fullName || data.user.username)}</strong>!<br><br>Your account is ready with <strong>1 Free Comprehensive SEO Audit</strong> with AI Strategy & PDF Report.`,
        icon: 'success',
        confirmButtonText: 'Let\'s Start Auditing'
      });
      if (typeof pendingAuthAction === 'function') {
        const action = pendingAuthAction;
        pendingAuthAction = null;
        action();
      }
    } else {
      const errMsg = data.error || 'Registration failed. Please review your details.';
      if (errEl) {
        errEl.textContent = errMsg;
        errEl.style.display = 'block';
      }
      showSwalAlert({
        title: 'Registration Error',
        text: errMsg,
        icon: 'error'
      });
    }
  } catch (err) {
    const errMsg = 'Network error: ' + err.message;
    if (errEl) {
      errEl.textContent = errMsg;
      errEl.style.display = 'block';
    }
    showSwalAlert({
      title: 'Connection Error',
      text: errMsg,
      icon: 'error'
    });
  } finally {
    if (btn) { btn.innerHTML = origText; btn.disabled = false; }
  }
}

async function handleLogout() {
  try {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include' // required to clear HttpOnly device cookie
      });
    }
  } catch (e) {
    console.warn('Logout request failed:', e);
  }
  localStorage.removeItem('seo_auth_token');
  authToken = null;
  currentUser = null;
  currentAuditId = null;
  currentAuditData = null;
  updateAuditStatusBanner(null, null);
  await checkAuthStatus();
  await loadAudits();
  showToast('You have been signed out.', 'info');
}

// Immediate window exports for inline HTML event handlers
window.checkAuthStatus = checkAuthStatus;
window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.handleLoginSubmit = handleLoginSubmit;
window.handleRegisterSubmit = handleRegisterSubmit;
window.handleLogout = handleLogout;
window.formatSafeDate = formatSafeDate;
window.updateAuditStatusBanner = updateAuditStatusBanner;

// ─── Admin Panel Controller (Multi-Tab Live Dashboard) ───────────────────────

let adminUsersCache = [];
let adminAuditsCache = [];
let adminReportsCache = [];

// ─── UI Helper: Numeric Count-Up Animation (Preserves real data) ──────────────
function animateCountUp(element, endVal, duration = 850) {
  if (!element) return;
  const target = parseInt(endVal, 10) || 0;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    element.textContent = target;
    return;
  }
  const startVal = parseInt(element.textContent, 10) || 0;
  if (startVal === target) {
    element.textContent = target;
    return;
  }
  const startTime = performance.now();
  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(startVal + (target - startVal) * ease);
    element.textContent = current;
    if (progress < 1) {
      requestAnimationFrame(update);
    } else {
      element.textContent = target;
    }
  }
  requestAnimationFrame(update);
}

// ─── UI Helper: 3D Tilt Micro-Interaction for Stat Cards ───────────────────
function initAdminCard3DTilt() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cards = document.querySelectorAll('#adminOverviewStatsRow .stat-card');
  cards.forEach(card => {
    if (card._hasTiltListener) return;
    card._hasTiltListener = true;

    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = ((y - centerY) / centerY) * -2.5;
      const rotateY = ((x - centerX) / centerX) * 2.5;
      card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
    });
  });
}

function switchAdminSubTab(tabName) {
  document.querySelectorAll('.admin-tab-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.admin-section-pane').forEach(pane => pane.classList.remove('active'));

  const btn = document.getElementById(`adminBtn-${tabName}`);
  const pane = document.getElementById(`adminTab-${tabName}`);
  if (btn) btn.classList.add('active');
  if (pane) pane.classList.add('active');

  if (tabName === 'overview') loadAdminOverview();
  if (tabName === 'users') loadAdminUsers();
  if (tabName === 'audits') loadAdminAudits();
  if (tabName === 'reports') loadAdminReports();
}

function loadAdminPanel() {
  return loadAdminOverview();
}

async function loadAdminOverview() {
  if (!authToken || !currentUser || currentUser.role !== 'admin') {
    navigate('dashboard');
    return;
  }

  const auditsTbody = document.getElementById('admRecentAuditsTbody');
  const usersTbody = document.getElementById('admRecentUsersTbody');
  if (auditsTbody && !auditsTbody.querySelector('.skeleton-shimmer')) {
    auditsTbody.innerHTML = `
      <tr class="skeleton-row"><td><div class="skeleton-shimmer skeleton-line"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td></tr>
      <tr class="skeleton-row"><td><div class="skeleton-shimmer skeleton-line"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td></tr>
    `;
  }
  if (usersTbody && !usersTbody.querySelector('.skeleton-shimmer')) {
    usersTbody.innerHTML = `
      <tr class="skeleton-row"><td><div class="skeleton-shimmer skeleton-line"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td></tr>
      <tr class="skeleton-row"><td><div class="skeleton-shimmer skeleton-line"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td><td><div class="skeleton-shimmer skeleton-line-sm"></div></td></tr>
    `;
  }

  try {
    const res = await fetch('/api/admin/overview', { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to load admin overview');

    const m = data.metrics || {};
    const tUsers = document.getElementById('admStatTotalUsers');
    const aUsers = document.getElementById('admStatActiveUsers');
    const tAudits = document.getElementById('admStatTotalAudits');
    const cAudits = document.getElementById('admStatCompletedAudits');
    const tWeb = document.getElementById('admStatTotalWebsites');
    const tRep = document.getElementById('admStatTotalReports');

    if (tUsers) animateCountUp(tUsers, m.totalUsers || 0);
    if (aUsers) aUsers.textContent = `${m.activeUsers || 0} Active • ${m.disabledUsers || 0} Disabled`;
    if (tAudits) animateCountUp(tAudits, m.totalAudits || 0);
    if (cAudits) cAudits.textContent = `${m.completedAudits || 0} Completed • ${m.failedAudits || 0} Failed`;
    if (tWeb) animateCountUp(tWeb, m.totalWebsites || 0);
    if (tRep) animateCountUp(tRep, m.totalReports || 0);

    initAdminCard3DTilt();

    // Render recent audits with score progress visualization
    if (auditsTbody) {
      if (data.recentAudits && data.recentAudits.length) {
        auditsTbody.innerHTML = data.recentAudits.map(a => {
          const score = typeof a.overall_score === 'number' ? a.overall_score : 0;
          const scoreFillClass = score >= 70 ? 'score-good' : (score >= 40 ? 'score-warn' : 'score-bad');
          const scoreBadgeClass = score >= 70 ? 'badge-low' : (score >= 40 ? 'badge-high' : 'badge-critical');
          const isCompleted = (a.status || '').toLowerCase() === 'completed';
          const statusPill = isCompleted
            ? `<span class="pill pill-completed">${escapeHtml(a.status)}</span>`
            : `<span class="pill ${a.status === 'failed' ? 'badge-critical' : 'badge-info'}">${escapeHtml(a.status || 'pending')}</span>`;

          return `
            <tr>
              <td>
                <strong class="adm-domain-truncate" title="${escapeHtml(a.domain || a.url)}">${escapeHtml(a.domain || a.url)}</strong><br>
                <small style="color:var(--secondary)">${formatSafeDate(a.created_at)}</small>
              </td>
              <td><small style="font-weight:600;color:var(--text);">${escapeHtml(a.user_username || a.user_email || 'System')}</small></td>
              <td>
                <div class="adm-score-container">
                  <div class="adm-score-top">
                    <span class="badge ${scoreBadgeClass}">${score}/100</span>
                  </div>
                  <div class="adm-score-bar-bg">
                    <div class="adm-score-bar-fill ${scoreFillClass}" style="width: ${Math.min(100, Math.max(0, score))}%"></div>
                  </div>
                </div>
              </td>
              <td>${statusPill}</td>
            </tr>
          `;
        }).join('');
      } else {
        auditsTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--secondary); padding: 1.5rem;">No audits recorded yet.</td></tr>';
      }
    }

    // Render recent registrations with avatar initials and truncated email
    if (usersTbody) {
      if (data.recentUsers && data.recentUsers.length) {
        usersTbody.innerHTML = data.recentUsers.map(u => {
          const initial = (u.username ? u.username[0] : (u.email ? u.email[0] : 'U')).toUpperCase();
          return `
            <tr>
              <td>
                <div class="adm-user-cell">
                  <div class="adm-avatar-circle">${escapeHtml(initial)}</div>
                  <div>
                    <strong class="adm-username-truncate" title="${escapeHtml(u.username || '—')}">${escapeHtml(u.username || '—')}</strong>
                  </div>
                </div>
              </td>
              <td><small class="adm-email-truncate" title="${escapeHtml(u.email)}">${escapeHtml(u.email)}</small></td>
              <td><span class="role-badge ${u.role === 'admin' ? 'role-admin' : 'role-user'}">${u.role}</span></td>
              <td><small style="color:var(--secondary)">${formatSafeDate(u.created_at)}</small></td>
            </tr>
          `;
        }).join('');
      } else {
        usersTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--secondary); padding: 1.5rem;">No registered users yet.</td></tr>';
      }
      const dashUsersTbody = document.getElementById('dashRecentUsersTbody');
      if (dashUsersTbody) {
        dashUsersTbody.innerHTML = usersTbody.innerHTML;
      }
    }
  } catch (err) {
    console.error('Admin overview load error:', err);
  }
}

function switchDashLowerTab(tab) {
  const streamTab = document.getElementById('dashTabStream');
  const usersTab = document.getElementById('dashTabUsers');
  const streamPane = document.getElementById('dashPaneStream');
  const usersPane = document.getElementById('dashPaneUsers');

  if (tab === 'users') {
    if (streamTab) streamTab.classList.remove('active');
    if (usersTab) usersTab.classList.add('active');
    if (streamPane) streamPane.style.display = 'none';
    if (usersPane) usersPane.style.display = 'block';
    if (typeof loadAdminStats === 'function' && currentUser && currentUser.role === 'admin') {
      loadAdminStats();
    }
  } else {
    if (usersTab) usersTab.classList.remove('active');
    if (streamTab) streamTab.classList.add('active');
    if (usersPane) usersPane.style.display = 'none';
    if (streamPane) streamPane.style.display = 'block';
  }
}
window.switchDashLowerTab = switchDashLowerTab;

async function loadAdminUsers() {
  const container = document.getElementById('adminUsersContainer');
  if (container) container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--secondary)"><i class="fa-solid fa-spinner fa-spin"></i> Loading users...</div>';

  try {
    const res = await fetch('/api/admin/users', { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    adminUsersCache = data.users || [];
    renderAdminUsersTable(adminUsersCache);
  } catch (err) {
    if (container) container.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--critical)"><i class="fa-solid fa-triangle-exclamation"></i> Error loading users: ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminUsersTable(users) {
  const container = document.getElementById('adminUsersContainer');
  if (!container) return;

  if (!users.length) {
    container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--secondary)">No matching users found.</div>';
    return;
  }

  let rows = users.map(u => {
    const auditBadge = u.auditStatus === 'locked'
      ? '<span class="pill badge-critical"><i class="fa-solid fa-lock"></i> LOCKED</span>'
      : '<span class="pill badge-low"><i class="fa-solid fa-circle-check"></i> AVAILABLE</span>';
    const accountBadge = u.accountStatus === 'disabled'
      ? '<span class="pill badge-high">DISABLED</span>'
      : '<span class="pill badge-low">ACTIVE</span>';
    const deviceBadge = u.device
      ? '<span class="pill badge-info"><i class="fa-solid fa-mobile-screen"></i> REGISTERED</span>'
      : '<span class="pill" style="background:var(--border);color:var(--secondary)">NONE</span>';
    const isPrimaryAdmin = u.role === 'admin' || (u.username && u.username.toUpperCase() === 'PUJA');
    const initial = (u.username ? u.username[0] : (u.email ? u.email[0] : 'U')).toUpperCase();

    return `<tr>
      <td>
        <div class="adm-user-cell">
          <div class="adm-avatar-circle">${escapeHtml(initial)}</div>
          <div>
            <strong style="color:var(--text-dark);">${escapeHtml(u.fullName || u.username || '—')}</strong>
            <br><small style="color:var(--secondary)">@${escapeHtml(u.username || '—')} &bull; <span class="adm-email-truncate" title="${escapeHtml(u.email)}">${escapeHtml(u.email)}</span></small>
          </div>
        </div>
      </td>
      <td><span class="role-badge ${u.role === 'admin' ? 'role-admin' : 'role-user'}">${u.role}</span></td>
      <td>${auditBadge}<br><small style="color:var(--secondary);font-size:0.72rem;font-weight:600;">${u.auditUsed}/${u.auditLimit} used</small></td>
      <td>${accountBadge}</td>
      <td>${deviceBadge}</td>
      <td><small style="color:var(--secondary)">${formatSafeDate(u.createdAt)}</small></td>
      <td>
        <div class="admin-action-btn-group">
          ${u.auditStatus === 'locked' ? `<button class="btn btn-sm btn-secondary" title="Reset audit usage" onclick="adminAction('reset-audit','${u.id}')"><i class="fa-solid fa-rotate-left"></i> Reset Audit</button>` : ''}
          ${u.device ? `<button class="btn btn-sm btn-secondary" title="Reset device binding" onclick="adminAction('reset-device','${u.id}')"><i class="fa-solid fa-mobile-screen"></i> Reset Device</button>` : ''}
          ${!isPrimaryAdmin ? (u.accountStatus === 'active' 
            ? `<button class="btn btn-sm" style="color:var(--critical);border:1px solid rgba(239,68,68,0.3)" title="Lock account" onclick="adminAction('lock','${u.id}')"><i class="fa-solid fa-ban"></i> Lock</button>` 
            : `<button class="btn btn-sm btn-secondary" title="Unlock account" onclick="adminAction('unlock','${u.id}')"><i class="fa-solid fa-unlock"></i> Unlock</button>`) : ''}
          ${!isPrimaryAdmin ? `<button class="btn btn-sm" style="color:var(--critical);border:1px solid rgba(239,68,68,0.3)" title="Delete user" onclick="adminAction('delete','${u.id}')"><i class="fa-solid fa-trash"></i></button>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');

  container.innerHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          <th>User / Email</th>
          <th>Role</th>
          <th>Audit Quota</th>
          <th>Account</th>
          <th>Device</th>
          <th>Registered</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function filterAdminUsersTable(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) {
    renderAdminUsersTable(adminUsersCache);
    return;
  }
  const filtered = adminUsersCache.filter(u => 
    (u.username && u.username.toLowerCase().includes(q)) ||
    (u.email && u.email.toLowerCase().includes(q)) ||
    (u.fullName && u.fullName.toLowerCase().includes(q))
  );
  renderAdminUsersTable(filtered);
}

async function loadAdminAudits() {
  const container = document.getElementById('adminAuditsContainer');
  if (container) container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--secondary)"><i class="fa-solid fa-spinner fa-spin"></i> Loading audits...</div>';

  try {
    const res = await fetch('/api/admin/audits', { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    adminAuditsCache = data.audits || [];
    renderAdminAuditsTable(adminAuditsCache);
  } catch (err) {
    if (container) container.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--critical)"><i class="fa-solid fa-triangle-exclamation"></i> Error: ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminAuditsTable(audits) {
  const container = document.getElementById('adminAuditsContainer');
  if (!container) return;

  if (!audits.length) {
    container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--secondary)">No audits recorded in system.</div>';
    return;
  }

  let rows = audits.map(a => {
    const score = typeof a.overall_score === 'number' ? a.overall_score : 0;
    const scoreFillClass = score >= 70 ? 'score-good' : (score >= 40 ? 'score-warn' : 'score-bad');
    const scoreBadgeClass = score >= 70 ? 'badge-low' : (score >= 40 ? 'badge-high' : 'badge-critical');
    const isCompleted = (a.status || '').toLowerCase() === 'completed';
    const statusPill = isCompleted
      ? `<span class="pill pill-completed">${escapeHtml(a.status)}</span>`
      : `<span class="pill ${a.status === 'failed' ? 'badge-critical' : 'badge-info'}">${escapeHtml(a.status || 'pending')}</span>`;

    return `<tr>
      <td><strong style="color:var(--text-dark);">${escapeHtml(a.domain || a.url)}</strong><br><small style="color:var(--secondary);word-break:break-all;">${escapeHtml(a.url)}</small></td>
      <td><small><strong>${escapeHtml(a.user_username || 'System')}</strong><br><span class="adm-email-truncate" title="${escapeHtml(a.user_email || '')}">${escapeHtml(a.user_email || '')}</span></small></td>
      <td>
        <div class="adm-score-container">
          <div class="adm-score-top">
            <span class="badge ${scoreBadgeClass}">${score}/100</span>
          </div>
          <div class="adm-score-bar-bg">
            <div class="adm-score-bar-fill ${scoreFillClass}" style="width: ${Math.min(100, Math.max(0, score))}%"></div>
          </div>
        </div>
      </td>
      <td>${statusPill}</td>
      <td><small style="font-weight:600;">${a.pages_analyzed || 0} scanned</small><br><small style="color:var(--secondary)">${a.issues_found || 0} issues</small></td>
      <td><small style="color:var(--secondary)">${formatSafeDate(a.created_at)}</small></td>
      <td>
        <div class="admin-action-btn-group">
          <button class="btn btn-sm btn-primary" title="View Audit Details" onclick="switchAudit('${a.id}'); navigate('audit-overview');"><i class="fa-solid fa-eye"></i> View</button>
          <button class="btn btn-sm btn-secondary" title="Download PDF" onclick="generatePdfForAudit('${a.id}')"><i class="fa-solid fa-file-pdf"></i> PDF</button>
          <button class="btn btn-sm" style="color:var(--critical);border:1px solid rgba(239,68,68,0.3)" title="Delete Audit" onclick="adminDeleteAudit('${a.id}')"><i class="fa-solid fa-trash"></i></button>
        </div>
      </td>
    </tr>`;
  }).join('');

  container.innerHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          <th>Website Target</th>
          <th>Account Owner</th>
          <th>SEO Score</th>
          <th>Status</th>
          <th>Pages & Issues</th>
          <th>Date</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function filterAdminAuditsTable(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) {
    renderAdminAuditsTable(adminAuditsCache);
    return;
  }
  const filtered = adminAuditsCache.filter(a =>
    (a.url && a.url.toLowerCase().includes(q)) ||
    (a.domain && a.domain.toLowerCase().includes(q)) ||
    (a.user_username && a.user_username.toLowerCase().includes(q)) ||
    (a.user_email && a.user_email.toLowerCase().includes(q))
  );
  renderAdminAuditsTable(filtered);
}

async function loadAdminReports() {
  const container = document.getElementById('adminReportsContainer');
  if (container) container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--secondary)"><i class="fa-solid fa-spinner fa-spin"></i> Loading reports...</div>';

  try {
    const res = await fetch('/api/admin/reports', { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    adminReportsCache = data.reports || [];
    renderAdminReportsTable(adminReportsCache);
  } catch (err) {
    if (container) container.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--critical)"><i class="fa-solid fa-triangle-exclamation"></i> Error: ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminReportsTable(reports) {
  const container = document.getElementById('adminReportsContainer');
  if (!container) return;

  if (!reports.length) {
    container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--secondary)">No generated reports available yet.</div>';
    return;
  }

  let rows = reports.map(r => `
    <tr>
      <td><strong>${escapeHtml(r.filename)}</strong><br><small style="color:var(--secondary)">Format: ${escapeHtml((r.format || 'pdf').toUpperCase())}</small></td>
      <td><strong>${escapeHtml(r.audit_domain || r.audit_url || 'Target Domain')}</strong></td>
      <td><small>${escapeHtml(r.user_username || r.user_email || 'System')}</small></td>
      <td><small style="color:var(--secondary)">${formatSafeDate(r.created_at)}</small></td>
      <td>
        <a href="/api/reports/download/${encodeURIComponent(r.filename)}" class="btn btn-sm btn-primary" download>
          <i class="fa-solid fa-download"></i> Download ${escapeHtml((r.format || 'pdf').toUpperCase())}
        </a>
      </td>
    </tr>
  `).join('');

  container.innerHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          <th>Report Filename</th>
          <th>Website Target</th>
          <th>Generated By</th>
          <th>Created Date</th>
          <th>Download</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

async function adminAction(action, userId) {
  const configs = {
    'reset-audit': {
      title: 'Reset Audit Quota?',
      text: 'Grant this user 1 fresh SEO audit? Their audit status will be restored to available.',
      icon: 'question',
      confirmButtonText: '<i class="fa-solid fa-rotate-left"></i> Yes, Grant 1 Audit'
    },
    'reset-device': {
      title: 'Reset Device Lock?',
      text: 'Clear the single-device binding for this account? The user will be able to bind a new device on next sign in.',
      icon: 'warning',
      confirmButtonText: '<i class="fa-solid fa-mobile-screen"></i> Yes, Clear Device'
    },
    'lock': {
      title: 'Lock User Account?',
      text: 'The user will be barred from signing in until an administrator unlocks the account.',
      icon: 'warning',
      confirmButtonText: '<i class="fa-solid fa-lock"></i> Yes, Lock Account'
    },
    'unlock': {
      title: 'Unlock User Account?',
      text: 'Restore sign-in access for this user account?',
      icon: 'question',
      confirmButtonText: '<i class="fa-solid fa-lock-open"></i> Yes, Unlock Account'
    },
    'delete': {
      title: 'Delete Account Permanently?',
      text: 'Are you sure you want to permanently delete this user account? All user metadata will be deleted.',
      icon: 'error',
      confirmButtonText: '<i class="fa-solid fa-trash"></i> Yes, Delete Account'
    }
  };

  const cfg = configs[action] || {
    title: 'Confirm Action',
    text: 'Are you sure you want to perform this administrative action?',
    icon: 'question',
    confirmButtonText: 'Yes, Proceed'
  };

  const result = await showSwalConfirm(cfg);
  if (!result || !result.isConfirmed) return;

  try {
    const url = action === 'delete' ? `/api/admin/users/${userId}` : `/api/admin/users/${userId}/${action}`;
    const method = action === 'delete' ? 'DELETE' : 'PUT';

    const res = await fetch(url, {
      method,
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (data.success) {
      showSwalToast(data.message || 'Action completed successfully', 'success');
      loadAdminUsers();
      loadAdminOverview();
    } else {
      showSwalAlert({
        title: 'Action Failed',
        text: data.error || 'The administrative action could not be completed.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Network Error',
      text: 'Error communicating with admin API: ' + err.message,
      icon: 'error'
    });
  }
}

async function adminDeleteAudit(auditId) {
  const result = await showSwalConfirm({
    title: 'Delete Audit Record?',
    text: 'Are you sure you want to permanently delete this audit and all its crawled pages, signals, and issues? This action cannot be undone.',
    icon: 'warning',
    confirmButtonText: '<i class="fa-solid fa-trash"></i> Yes, Delete Audit'
  });
  if (!result || !result.isConfirmed) return;

  try {
    const res = await fetch(`/api/audits/${auditId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (data.success) {
      showSwalToast('Audit permanently deleted.', 'success');
      if (currentAuditId === auditId) {
        currentAuditId = null;
        currentAuditData = null;
      }
      await checkAuthStatus();
      await loadAudits();
      await loadAdminAudits();
      await loadAdminOverview();
      if (typeof loadHistoryView === 'function') {
        try { loadHistoryView(); } catch (e) {}
      }
    } else {
      showSwalAlert({
        title: 'Delete Failed',
        text: data.error || 'Could not delete audit record.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Network Error',
      text: 'Network error deleting audit: ' + err.message,
      icon: 'error'
    });
  }
}

async function generatePdfForAudit(auditId) {
  showToast('Generating PDF report...', 'info');
  try {
    const res = await fetch(`/api/reports/pdf/${auditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (data.success && data.report && data.report.url) {
      window.open(data.report.url, '_blank');
      showToast('PDF ready! Download started.', 'success');
    } else {
      showToast(data.error || 'Failed to generate PDF', 'error');
    }
  } catch (err) {
    showToast('PDF error: ' + err.message, 'error');
  }
}

window.loadAdminPanel = loadAdminOverview;
window.loadAdminOverview = loadAdminOverview;
window.loadAdminUsers = loadAdminUsers;
window.filterAdminUsersTable = filterAdminUsersTable;
window.loadAdminAudits = loadAdminAudits;
window.filterAdminAuditsTable = filterAdminAuditsTable;
window.loadAdminReports = loadAdminReports;
window.switchAdminSubTab = switchAdminSubTab;
window.adminAction = adminAction;
window.adminDeleteAudit = adminDeleteAudit;
window.generatePdfForAudit = generatePdfForAudit;
window.switchAuthPageTab = switchAuthPageTab;
window.togglePasswordVisibility = togglePasswordVisibility;
window.handleAuthPageLogin = handleAuthPageLogin;
window.handleAuthPageRegister = handleAuthPageRegister;

// ─── Environment Mode Switcher (Live vs Local Dev Server) ─────────────────

function setAuditMode(mode) {
  activeAuditMode = mode;
  const liveBtn = document.getElementById('modeBtnLive');
  const localBtn = document.getElementById('modeBtnLocal');
  const input = document.getElementById('quickUrl');
  const desc = document.getElementById('launcherModeDesc');
  const samples = document.getElementById('quickSampleRow');

  if (mode === 'local') {
    if (localBtn) localBtn.classList.add('active');
    if (liveBtn) liveBtn.classList.remove('active');
    if (input) input.placeholder = 'Enter local URL (e.g. http://localhost:3000 or http://127.0.0.1:8080)';
    if (desc) desc.innerHTML = '<strong>Local Dev Mode:</strong> Audits localhost, 127.0.0.1, dev ports (3000, 5173, 8080), and staging servers without requiring live DNS or public SSL certificates.';
    if (samples) {
      samples.innerHTML = `
        <small style="color: var(--secondary); font-weight: 600;">Try local sample:</small>
        <button type="button" class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 0.2rem 0.6rem;" onclick="startSampleAudit('http://localhost:3000')"><i class="fa-solid fa-laptop-code"></i> localhost:3000</button>
        <button type="button" class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 0.2rem 0.6rem;" onclick="startSampleAudit('http://127.0.0.1:8080')"><i class="fa-solid fa-laptop-code"></i> 127.0.0.1:8080</button>
        <button type="button" class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 0.2rem 0.6rem;" onclick="startSampleAudit('http://localhost:5173')"><i class="fa-solid fa-laptop-code"></i> localhost:5173 (Vite)</button>
      `;
    }
  } else {
    if (liveBtn) liveBtn.classList.add('active');
    if (localBtn) localBtn.classList.remove('active');
    if (input) input.placeholder = 'Enter domain or URL (e.g. example.com or https://example.com)';
    if (desc) desc.innerHTML = '<strong>Live Mode:</strong> Deep-crawls public domains, validates SSL/HTTPS certificates, robots.txt, XML sitemaps, mobile viewport, canonicals, and Core Web Vitals.';
    if (samples) {
      samples.innerHTML = `
        <small style="color: var(--secondary); font-weight: 600;">Try sample (1-click):</small>
        <button type="button" class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 0.2rem 0.6rem;" onclick="startSampleAudit('example.com')">example.com</button>
        <button type="button" class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 0.2rem 0.6rem;" onclick="startSampleAudit('wikipedia.org')">wikipedia.org</button>
        <button type="button" class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 0.2rem 0.6rem;" onclick="startSampleAudit('http://localhost:3000')"><i class="fa-solid fa-laptop-code"></i> localhost:3000</button>
      `;
    }
  }
}

function setModalAuditMode(mode) {
  activeAuditMode = mode;
  const liveCard = document.getElementById('modalModeLiveCard');
  const localCard = document.getElementById('modalModeLocalCard');
  const input = document.getElementById('modalUrl');

  if (mode === 'local') {
    if (localCard) {
      localCard.classList.add('active');
      localCard.style.borderColor = 'var(--primary)';
      const radio = localCard.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
    }
    if (liveCard) {
      liveCard.classList.remove('active');
      liveCard.style.borderColor = 'var(--border)';
    }
    if (input) input.placeholder = 'http://localhost:3000 or http://127.0.0.1:8080';
  } else {
    if (liveCard) {
      liveCard.classList.add('active');
      liveCard.style.borderColor = 'var(--primary)';
      const radio = liveCard.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
    }
    if (localCard) {
      localCard.classList.remove('active');
      localCard.style.borderColor = 'var(--border)';
    }
    if (input) input.placeholder = 'example.com or https://example.com';
  }
}

// ─── Initialization ─────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Theme (Dark / Light) according to persistent user preference
  if (typeof ThemeManager !== 'undefined' && typeof ThemeManager.init === 'function') {
    ThemeManager.init();
  }

  // Initialize Global Footer component on all pages & layouts
  if (typeof Footer !== 'undefined' && typeof Footer.init === 'function') {
    Footer.init();
  }

  // Bulletproof navigation binding
  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const view = link.getAttribute('data-view');
      if (view) navigate(view);
    });
  });

  checkAuthStatus();
  loadAudits();
  loadSettings();
  initMobileSidebar();
  initSiteVerveContentProtection();
  syncReportRoleUI();

  const authLoginBtn = document.getElementById('authLoginBtn');
  if (authLoginBtn) {
    authLoginBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openAuthModal('login');
    });
  }

  const authRegisterBtn = document.getElementById('authRegisterBtn');
  if (authRegisterBtn) {
    authRegisterBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openAuthModal('register');
    });
  }
});

// ─── Mobile Sidebar Toggle ───────────────────────────────────────────────────

function initMobileSidebar() {
  const toggle = document.getElementById('sidebarToggle');
  const closeBtn = document.getElementById('sidebarCloseBtn');
  const sidebar = document.getElementById('mainSidebar') || document.querySelector('.sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar) return;

  function openSidebar() {
    sidebar.classList.add('mobile-open');
    if (overlay) overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    sidebar.classList.remove('mobile-open');
    if (overlay) overlay.classList.remove('show');
    document.body.style.overflow = '';
  }

  if (toggle) toggle.addEventListener('click', openSidebar);
  if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
  if (overlay) overlay.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (sidebar.classList.contains('mobile-open')) closeSidebar();
      closePageInspector();
      closeNewAuditModal();
    }
  });
}

// ─── Popup / Toast Notification System ─────────────────────────────────────

function hidePopupMessage() {
  const popup = document.getElementById('popupMessageBox');
  if (!popup) return;
  popup.classList.remove('show');
}

function showPopupMessage(title, message, type = 'info', duration = 3500) {
  const popup = document.getElementById('popupMessageBox');
  const titleEl = document.getElementById('popupMessageTitle');
  const contentEl = document.getElementById('popupMessageContent');
  if (!popup || !titleEl || !contentEl) return;

  const typeMap = {
    success: { title: 'Success', color: 'var(--low)' },
    error: { title: 'Error', color: 'var(--critical)' },
    warning: { title: 'Warning', color: 'var(--high)' },
    info: { title: 'Notice', color: 'var(--primary-dark)' }
  };

  const selected = typeMap[type] || typeMap.info;
  titleEl.textContent = title || selected.title;
  contentEl.textContent = message || 'Please try again.';
  popup.style.borderTop = `4px solid ${selected.color}`;
  popup.classList.add('show');

  clearTimeout(window.popupMessageTimeout);
  window.popupMessageTimeout = setTimeout(() => hidePopupMessage(), duration);
}

function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
  toast.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${escapeHtml(message)}</span>`;

  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));

  showPopupMessage(type === 'success' ? 'Success' : type === 'error' ? 'Error' : type === 'warning' ? 'Warning' : 'Notice', message, type, duration);

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 350);
  }, duration);
}

// ─── View Navigation ────────────────────────────────────────────────────────

function navigate(viewName) {
  if (!viewName) return;

  // Protect views: if not logged in, show auth page
  if (!currentUser) {
    showAuthPage('login');
    return;
  }

  // Protect admin view: only admin role can access
  if (viewName === 'admin' && currentUser.role !== 'admin') {
    showToast('Access Denied: Administrator role required', 'critical');
    navigate('dashboard');
    return;
  }

  document.querySelectorAll('.view-section').forEach(el => {
    el.style.display = 'none';
  });
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.remove('active');
  });

  const targetView = document.getElementById(`view-${viewName}`);
  const targetNav = document.querySelector(`.nav-item[data-view="${viewName}"]`);

  if (targetView) targetView.style.display = 'block';
  if (targetNav) targetNav.classList.add('active');

  // Close mobile sidebar on navigate
  document.querySelector('.sidebar')?.classList.remove('mobile-open');
  document.getElementById('sidebarOverlay')?.classList.remove('show');
  document.body.style.overflow = '';

  const titles = {
    'dashboard': { title: 'Dashboard & Launcher', sub: 'Start a new website SEO crawl or view recent audits' },
    'website-intelligence': { title: 'Website Intelligence Hub', sub: 'Unified overview of your domain across all modules' },
    'audit-overview': { title: 'Audit Overview & Scorecard', sub: 'Comprehensive health score and breakdown of core SEO categories' },
    'ai-intelligence': { title: 'AI Intelligence & Executive Recommendations', sub: 'Deep AI interpretations, quick-wins, priority matrix, and auto-fix code' },
    'site-health': { title: 'Site Health Breakdown', sub: 'Category-level inspection of technical, on-page, content, and schema signals' },
    'pages-explorer': { title: 'Crawled Page Explorer', sub: 'Inspect individual page metadata, heading trees, and AI optimization suggestions' },
    'issues-engine': { title: 'SEO Issues Engine', sub: 'Filterable issue checklist with developer instructions and impact analysis' },
    'detailed-audit': { title: 'Detailed Benchmark Audit', sub: 'Granular PASS/WARNING/FAIL SEO test matrix with actual values, evidence, and fix instructions' },
    'ai-chat': { title: 'AI SEO Chat Consultant', sub: 'Ask questions grounded strictly in verified audit data with citations' },
    'keywords-serp': { title: 'Keyword Intelligence & SERP Analysis', sub: 'Target keyword discovery, intent classification, difficulty metrics, and SERP feature landscape' },
    'content-studio': { title: 'SEO Content Studio & Workflows', sub: 'The SEO Chain pipeline, Prompt Library workflows, AI Content Machine, and Content Refresh' },
    'backlinks': { title: 'Backlink & Authority Analysis', sub: 'Referring domain health, anchor text distribution, and risk classifications' },
    'competitor': { title: 'Competitor SEO Benchmarking', sub: 'Side-by-side crawl comparison, 11-category matrix, and gap analysis' },
    'history': { title: 'Historical Snapshots & Progression', sub: 'Compare audit milestones, track category score deltas, and detect regressions' },
    'automation': { title: 'Automation Engine (n8n-Style)', sub: 'Multi-step automated workflows, scheduled crawls, competitor benchmarking, and webhook dispatchers' },
    'reports': { title: 'Reports & Export Center', sub: 'Download client-ready PDF reports, Excel workbooks, or developer sprint tasks' },
    'settings': { title: 'Settings & AI Providers', sub: 'Configure OpenAI, Anthropic, Gemini, backlink providers, and crawl rules' },
    'admin': { title: 'Admin Panel', sub: 'Manage registered users, audit statuses, and device bindings' },
    'growth': { title: 'Growth & Lead Intelligence', sub: 'Unified LinkedIn Campaigns, Marketing tracking, and Lead scoring pipeline' }
  };

  const titleEl = document.getElementById('viewTitle');
  const subEl = document.getElementById('viewSubtitle');
  if (titles[viewName]) {
    if (titleEl) titleEl.textContent = titles[viewName].title;
    if (subEl) subEl.textContent = titles[viewName].sub;
  }

  // View-specific data loaders
  if (viewName === 'website-intelligence' && currentAuditId) loadWebsiteIntelligenceView();
  if (viewName === 'audit-overview' && currentAuditId) loadAuditDetails(currentAuditId);
  if (viewName === 'ai-intelligence' && currentAuditId) loadAIInsights();
  if (viewName === 'keywords-serp' && currentAuditId) loadKeywordsAndSerpView();
  if (viewName === 'content-studio' && currentAuditId) loadContentStudioView();
  if (viewName === 'pages-explorer' && currentAuditId) loadPages();
  if (viewName === 'issues-engine' && currentAuditId) loadIssues();
  if (viewName === 'detailed-audit' && currentAuditId) loadDetailedAuditView(currentAuditId);
  if (viewName === 'growth') loadGrowthView();
  if (viewName === 'site-health' && currentAuditId) switchHealthTab('technical');
  if (viewName === 'backlinks' && currentAuditId) loadBacklinksView();
  if (viewName === 'competitor') loadCompetitorView();
  if (viewName === 'history') loadHistoryView();
  if (viewName === 'automation') loadAutomationView();
  if (viewName === 'ai-chat' && currentAuditId) loadChatHistory();
  if (viewName === 'reports') updateReportsView();
  if (viewName === 'admin') loadAdminPanel();
}

// ─── Audits View Reset & State Cleanup ─────────────────────────────────────

function resetAuditViews() {
  currentAuditId = null;
  currentAuditData = null;
  allPagesCache = [];
  allIssuesCache = [];

  const select = document.getElementById('globalAuditSelect');
  if (select) select.innerHTML = '<option value="">No Audit Selected</option>';

  // Hide topbar actions
  const reanalyzeBtn = document.getElementById('reanalyzeAiBtn');
  if (reanalyzeBtn) reanalyzeBtn.style.display = 'none';
  const editBtn = document.getElementById('editAuditBtn');
  if (editBtn) editBtn.style.display = 'none';
  const rerunBtn = document.getElementById('rerunAuditBtn');
  if (rerunBtn) rerunBtn.style.display = 'none';
  const deleteBtn = document.getElementById('deleteAuditBtn');
  if (deleteBtn) deleteBtn.style.display = 'none';

  // Overview Target Domain Banner
  const ovDomain = document.getElementById('overviewDomainName');
  if (ovDomain) ovDomain.textContent = 'No audit selected';
  const ovUrl = document.getElementById('overviewAuditUrl');
  if (ovUrl) ovUrl.textContent = '—';
  const ovDate = document.getElementById('overviewAuditDate');
  if (ovDate) ovDate.textContent = '—';
  const ovPill = document.getElementById('overviewAuditStatusPill');
  if (ovPill) { ovPill.textContent = 'Inactive'; ovPill.className = 'pill'; }

  // Overview scorecard metrics
  const scoreValEl = document.getElementById('overviewScoreVal');
  if (scoreValEl) scoreValEl.textContent = '0';
  const scoreRingEl = document.getElementById('overviewScoreRing');
  if (scoreRingEl) scoreRingEl.style.setProperty('--score', 0);
  const scoreStatusEl = document.getElementById('overviewScoreStatus');
  if (scoreStatusEl) scoreStatusEl.textContent = 'No active audit';
  const pagesCountEl = document.getElementById('overviewPagesCount');
  if (pagesCountEl) pagesCountEl.textContent = '0';
  const indexableEl = document.getElementById('overviewIndexablePages');
  if (indexableEl) indexableEl.textContent = '0 of 0 Indexable';
  const critEl = document.getElementById('overviewCriticalCount');
  if (critEl) critEl.textContent = '0';
  const highEl = document.getElementById('overviewHighCount');
  if (highEl) highEl.textContent = '0';

  // Destroy Charts
  if (categoryChartInstance) {
    try { categoryChartInstance.destroy(); } catch (e) {}
    categoryChartInstance = null;
  }
  if (pieChartInstance) {
    try { pieChartInstance.destroy(); } catch (e) {}
    pieChartInstance = null;
  }
  if (lineChartInstance) {
    try { lineChartInstance.destroy(); } catch (e) {}
    lineChartInstance = null;
  }

  // Clear technical signals & actionable cards
  const techList = document.getElementById('technicalSignalsList');
  if (techList) techList.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--secondary)">No audit selected.</div>';
  const actionGrid = document.getElementById('seoImprovementActionGrid');
  if (actionGrid) actionGrid.innerHTML = '';

  // Clear Issues & Pages Lists
  const issuesContainer = document.getElementById('issuesListContainer');
  if (issuesContainer) {
    issuesContainer.innerHTML = `
      <div style="text-align:center; padding:3rem 2rem;">
        <i class="fa-solid fa-folder-open" style="font-size:2.5rem; color:var(--secondary); margin-bottom:1rem; display:block;"></i>
        <strong style="color:var(--text-dark); font-size:1.05rem; display:block; margin-bottom:0.5rem;">No Active Audit Selected</strong>
        <span style="color:var(--secondary); font-size:0.88rem;">Select or create an audit from the Dashboard to view detected issues.</span>
      </div>`;
  }
  const pagesTbody = document.getElementById('pagesTableTbody');
  if (pagesTbody) {
    pagesTbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:2rem;color:var(--secondary)">No crawled pages available.</td></tr>';
  }

  // Clear Reports View
  const repDomain = document.getElementById('reportsDomainName');
  if (repDomain) repDomain.textContent = 'No audit selected';
  const repScore = document.getElementById('reportsOverallScore');
  if (repScore) repScore.textContent = '--';
  const repPages = document.getElementById('reportsPagesCount');
  if (repPages) repPages.textContent = '--';
  const repIssues = document.getElementById('reportsIssuesCount');
  if (repIssues) repIssues.textContent = '--';
  const repBadge = document.getElementById('reportsAuditBadge');
  if (repBadge) repBadge.style.display = 'none';

  // Clear Competitor target display
  const compTarget = document.getElementById('compTargetDisplay');
  if (compTarget) compTarget.value = '';
}
window.resetAuditViews = resetAuditViews;

// ─── Audits Loader & Selector ───────────────────────────────────────────────

async function loadAudits() {
  const tbody = document.getElementById('recentAuditsTbody');
  const select = document.getElementById('globalAuditSelect');

  try {
    const res = await fetch('/api/audits');

    if (res.status === 401) {
      if (select) select.innerHTML = '<option value="">Sign in to select audit...</option>';
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" style="text-align:center; padding:3.5rem 1.5rem;">
              <div style="color:var(--secondary); display:flex; flex-direction:column; align-items:center; gap:0.75rem; max-width:420px; margin:0 auto;">
                <div style="width:48px; height:48px; border-radius:50%; background:var(--primary-subtle); display:flex; align-items:center; justify-content:center;">
                  <i class="fa-solid fa-lock" style="font-size:1.4rem; color:var(--primary-dark);"></i>
                </div>
                <strong style="font-size:1.05rem; color:var(--text-dark);">Please Sign In to View Audits</strong>
                <span style="font-size:0.88rem; line-height:1.45;">Sign in or create a free account to view your audit history, run new website scans, and download executive reports.</span>
                <div style="display:flex; gap:0.5rem; margin-top:0.5rem; flex-wrap:wrap; justify-content:center;">
                  <button class="btn btn-sm btn-primary" onclick="openAuthModal('login', () => loadAudits())">
                    <i class="fa-solid fa-arrow-right-to-bracket"></i> Sign In
                  </button>
                  <button class="btn btn-sm btn-secondary" onclick="openAuthModal('register', () => loadAudits())">
                    <i class="fa-solid fa-user-plus"></i> Create Account
                  </button>
                </div>
              </div>
            </td>
          </tr>`;
      }
      resetAuditViews();
      return;
    }

    const data = await res.json();
    if (!data.success) {
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" style="text-align:center; padding:2rem; color:var(--critical);">
              <i class="fa-solid fa-triangle-exclamation"></i> Failed to load audits: ${escapeHtml(data.error || 'Unknown error')}
            </td>
          </tr>`;
      }
      return;
    }

    if (select) select.innerHTML = '<option value="">Select Audit...</option>';

    if (!data.audits || data.audits.length === 0) {
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" style="text-align:center; padding:3rem 2rem;">
              <div style="color:var(--secondary); display:flex; flex-direction:column; align-items:center; gap:0.75rem;">
                <i class="fa-solid fa-magnifying-glass" style="font-size:2.5rem; color:var(--primary);"></i>
                <strong style="font-size:1.05rem; color:var(--text-dark);">No audits yet</strong>
                <span style="font-size:0.88rem;">Enter a URL above and click START AUDIT to begin.</span>
              </div>
            </td>
          </tr>`;
      }
      resetAuditViews();
      return;
    }

    let rowsHtml = '';
    data.audits.forEach(a => {
      const scoreColor = a.overall_score >= 80 ? 'var(--low)' : (a.overall_score >= 60 ? 'var(--high)' : 'var(--critical)');
      const statusBadge = (a.status === 'completed' || a.status === 'partial')
        ? '<span class="pill badge-low">Completed</span>'
        : (a.status === 'crawling' || a.status === 'analyzing' || a.status === 'pending'
          ? '<span class="pill badge-high"><i class="fa-solid fa-spinner fa-spin"></i> Running</span>'
          : '<span class="pill badge-critical">Failed</span>');

      rowsHtml += `
        <tr>
          <td><strong>${escapeHtml(a.domain)}</strong><br><small style="color:var(--secondary);">${escapeHtml(a.url)}</small></td>
          <td>${statusBadge}</td>
          <td><span style="font-weight:800; font-size:1.15rem; color:${scoreColor};">${a.overall_score || 0}/100</span></td>
          <td><strong>${a.pages_analyzed || a.pages_discovered || 0}</strong></td>
          <td><span class="pill ${a.issues_found > 0 ? 'badge-high' : 'badge-low'}">${a.issues_found || 0}</span></td>
          <td><small style="color:var(--secondary);">${formatSafeDate(a.created_at)}</small></td>
          <td>
            <button class="btn btn-sm btn-primary" onclick="switchAudit('${a.id}')"><i class="fa-solid fa-arrow-right"></i> View</button>
            <button class="btn btn-sm btn-secondary" style="color:var(--critical); margin-left:0.35rem;" onclick="deleteAudit('${a.id}', event)" title="Delete Audit"><i class="fa-solid fa-trash"></i></button>
          </td>
        </tr>`;

      if (select) select.innerHTML += `<option value="${a.id}">${escapeHtml(a.domain)} (${a.overall_score || 0}/100)</option>`;
    });

    if (tbody) tbody.innerHTML = rowsHtml;

    // Check if current active audit still exists
    const currentStillExists = data.audits.some(a => a.id === currentAuditId);
    if (!currentStillExists) {
      currentAuditId = data.audits[0].id;
    }

    if (currentAuditId) {
      if (select) select.value = currentAuditId;
      loadAuditDetails(currentAuditId);
    }
  } catch (err) {
    console.error('Error loading audits:', err);
  }
}

async function switchAudit(auditId) {
  if (!auditId) return;
  currentAuditId = auditId;
  const select = document.getElementById('globalAuditSelect');
  if (select) select.value = auditId;

  navigate('audit-overview');
  await loadAuditDetails(auditId);
}

async function loadAuditDetails(auditId) {
  if (!auditId) return;
  try {
    const res = await fetch(`/api/audits/${auditId}`);
    const data = await res.json();
    if (!data.success) return;

    currentAuditData = data;
    const audit = data.audit;

    // If still running, start polling status updates
    if (audit.status === 'crawling' || audit.status === 'pending' || audit.status === 'analyzing') {
      startPollingProgress(auditId);
    }

    // Toggle Action Buttons Visibility
    const reanalyzeBtn = document.getElementById('reanalyzeAiBtn');
    if (reanalyzeBtn) reanalyzeBtn.style.display = 'inline-flex';
    const editBtn = document.getElementById('editAuditBtn');
    if (editBtn) editBtn.style.display = 'inline-flex';
    const rerunBtn = document.getElementById('rerunAuditBtn');
    if (rerunBtn) rerunBtn.style.display = 'inline-flex';
    const deleteBtn = document.getElementById('deleteAuditBtn');
    if (deleteBtn) deleteBtn.style.display = 'inline-flex';

    // Update Overview Active Target Domain Header Banner
    const ovDomain = document.getElementById('overviewDomainName');
    if (ovDomain) ovDomain.textContent = audit.domain || audit.url || 'Active Audit';
    const ovUrl = document.getElementById('overviewAuditUrl');
    if (ovUrl) ovUrl.textContent = audit.url || '—';
    const ovDate = document.getElementById('overviewAuditDate');
    if (ovDate) ovDate.textContent = 'Crawled ' + formatSafeDate(audit.created_at);
    const ovPill = document.getElementById('overviewAuditStatusPill');
    const isComplete = audit.status === 'completed' || audit.status === 'partial' || audit.status === 'blocked';
    if (ovPill) {
      let pillText = (audit.status || 'Active').toUpperCase();
      let pillClass = 'badge-high';
      if (audit.audit_mode === 'sample' || audit.status === 'sample') {
        pillText = 'SAMPLE AUDIT';
        pillClass = 'badge-info';
      } else if (audit.status === 'blocked') {
        pillText = 'BLOCKED (ACCESS RESTRICTED)';
        pillClass = 'badge-critical';
      } else if (audit.status === 'partial') {
        pillText = 'PARTIAL (PROVISIONAL)';
        pillClass = 'badge-high';
      } else if (audit.status === 'completed') {
        pillText = 'COMPLETED';
        pillClass = 'badge-low';
      } else if (audit.status === 'failed') {
        pillText = 'FAILED';
        pillClass = 'badge-critical';
      }
      ovPill.textContent = pillText;
      ovPill.className = 'pill ' + pillClass;
      if (isComplete) {
        setOverlayStage(9, audit.status === 'blocked' ? 'Audit Finished — Crawl Blocked by Target' : 'Audit Complete — All Stages Finished', 'COMPLETE');
      }
    }

    // Update Overview Cards
    const isScoreUnavailable = (audit.overall_score == null || audit.score_status === 'unavailable');
    const scoreVal = isScoreUnavailable ? '--' : audit.overall_score;
    const scoreValEl = document.getElementById('overviewScoreVal');
    if (scoreValEl) scoreValEl.textContent = scoreVal;
    const scoreRingEl = document.getElementById('overviewScoreRing');
    if (scoreRingEl) scoreRingEl.style.setProperty('--score', isScoreUnavailable ? 0 : audit.overall_score);

    let scoreStatus = 'SEO score unavailable — insufficient crawl data';
    if (!isScoreUnavailable) {
      scoreStatus = audit.overall_score >= 85 ? 'Excellent Health' : (audit.overall_score >= 70 ? 'Good / Needs Optimization' : 'Critical Flaws Present');
      if (audit.status === 'partial' || audit.score_status === 'provisional') {
        scoreStatus += ' (Provisional — ' + (audit.pages_analyzed || 0) + ' Pages Analyzed)';
      }
    } else {
      scoreStatus = 'SEO score unavailable — insufficient crawl data';
    }
    const scoreStatusEl = document.getElementById('overviewScoreStatus');
    if (scoreStatusEl) scoreStatusEl.textContent = scoreStatus;

    const pagesCountEl = document.getElementById('overviewPagesCount');
    if (pagesCountEl) pagesCountEl.textContent = audit.pages_analyzed || audit.pages_discovered || 0;
    const indexableEl = document.getElementById('overviewIndexablePages');
    if (indexableEl) {
      const indexableCount = audit.indexable_pages_count != null ? audit.indexable_pages_count : 0;
      const totalPages = audit.pages_analyzed || audit.pages_discovered || 0;
      if (isScoreUnavailable && indexableCount === 0) {
        indexableEl.textContent = `0 of ${totalPages} (Unverified / Blocked)`;
      } else {
        indexableEl.textContent = `${indexableCount} of ${totalPages} Indexable`;
      }
    }
    const critEl = document.getElementById('overviewCriticalCount');
    if (critEl) critEl.textContent = data.issuesCount?.critical || 0;
    const highEl = document.getElementById('overviewHighCount');
    if (highEl) highEl.textContent = data.issuesCount?.high || 0;

    // Pre-fetch issues for actionable remediation cards
    try {
      const iRes = await fetch(`/api/audits/${auditId}/issues`);
      const iData = await iRes.json();
      if (iData.success && Array.isArray(iData.issues)) {
        allIssuesCache = iData.issues;
        data.issues = iData.issues;
      }
    } catch (e) {
      console.warn('Issues fetch warning:', e);
    }

    // Safely render visual elements
    try { renderCategoryChart(audit); } catch (e) { console.warn('Category chart render:', e); }
    try { renderIssuePieChart(data.issuesCount || {}); } catch (e) { console.warn('Pie chart render:', e); }
    try { renderSignalTrendLineChart(audit); } catch (e) { console.warn('Line chart render:', e); }
    try { renderTechnicalSignals(audit); } catch (e) { console.warn('Technical signals render:', e); }
    try { renderSeoImprovementActions(data); } catch (e) { console.warn('SEO actions render:', e); }
    try { renderScoreTransparency(audit, data.scoreBreakdown); } catch (e) { console.warn('Score transparency render:', e); }
    try { updateReportsView(); } catch (e) { console.warn('Reports view update:', e); }

    // Fetch homepage details to populate deep inspection widgets
    try {
      const pRes = await fetch(`/api/audits/${auditId}/pages`);
      const pData = await pRes.json();
      if (pData.success && pData.pages && pData.pages.length > 0) {
        allPagesCache = pData.pages;
        const homepage = pData.pages.find(p => p.page_type === 'homepage') || pData.pages[0];
        try { renderSerpPreview(homepage, audit); } catch (e) { console.warn('SERP render error:', e); }
        try { renderHeadingsTree(homepage); } catch (e) { console.warn('Headings render error:', e); }
        try { renderKeywordDensity(homepage, audit); } catch (e) { console.warn('Keyword render error:', e); }
        try { renderSocialPreview(homepage, audit); } catch (e) { console.warn('Social render error:', e); }
      }
    } catch (pe) {
      console.warn('Deep widgets fetch error:', pe);
    }
  } catch (err) {
    console.error('Error loading audit detail:', err);
  }
}

function renderSeoImprovementActions(data) {
  const grid = document.getElementById('seoImprovementActionGrid');
  if (!grid) return;

  const audit = data.audit || {};
  const issues = data.issues || [];
  const criticalIssues = issues.filter(i => i.severity === 'critical');
  const highIssues = issues.filter(i => i.severity === 'high');
  const onpageIssues = issues.filter(i => i.category === 'onpage' || i.category === 'content');
  const techIssues = issues.filter(i => i.category === 'technical' || i.category === 'schema' || i.category === 'indexability');

  grid.innerHTML = `
    <div class="stat-card" style="border-left: 4px solid var(--critical);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="pill badge-critical">IMMEDIATE ATTENTION</span>
        <strong style="color:var(--critical); font-size:0.85rem;">${criticalIssues.length} Critical Issues</strong>
      </div>
      <h4 style="font-size:1rem; font-weight:700; color:var(--text-dark); margin-bottom:0.4rem;">
        <i class="fa-solid fa-triangle-exclamation" style="color:var(--critical);"></i> Eliminate Indexation & Crawl Blockers
      </h4>
      <p style="font-size:0.84rem; color:var(--secondary); line-height:1.5; margin-bottom:0.75rem;">
        ${criticalIssues.length > 0 ? escapeHtml(criticalIssues[0].description) : 'No critical crawl errors found. Server response codes and robots directives are healthy.'}
      </p>
      <div style="margin-top:auto;">
        <button class="btn btn-sm btn-outline-primary" style="width:100%; justify-content:center;" onclick="navigate('issues-engine')">
          <i class="fa-solid fa-wrench"></i> Fix Critical Issues (${criticalIssues.length})
        </button>
      </div>
    </div>

    <div class="stat-card" style="border-left: 4px solid var(--high);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="pill badge-high">HIGH IMPACT</span>
        <strong style="color:var(--high); font-size:0.85rem;">${highIssues.length} High Risks</strong>
      </div>
      <h4 style="font-size:1rem; font-weight:700; color:var(--text-dark); margin-bottom:0.4rem;">
        <i class="fa-solid fa-tags" style="color:var(--high);"></i> Optimize Metadata & Organic CTR
      </h4>
      <p style="font-size:0.84rem; color:var(--secondary); line-height:1.5; margin-bottom:0.75rem;">
        ${highIssues.length > 0 ? escapeHtml(highIssues[0].description) : 'Ensure all title tags (50–60 chars) and meta descriptions (150–160 chars) are unique.'}
      </p>
      <div style="margin-top:auto;">
        <button class="btn btn-sm btn-outline-primary" style="width:100%; justify-content:center;" onclick="navigate('pages-explorer')">
          <i class="fa-solid fa-magnifying-glass"></i> Inspect Page Metadata
        </button>
      </div>
    </div>

    <div class="stat-card" style="border-left: 4px solid var(--primary-dark);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="pill badge-info">CONTENT & DEPTH</span>
        <strong style="color:var(--primary-dark); font-size:0.85rem;">Score: ${audit.content_score || 0}/100</strong>
      </div>
      <h4 style="font-size:1rem; font-weight:700; color:var(--text-dark); margin-bottom:0.4rem;">
        <i class="fa-solid fa-align-left" style="color:var(--primary-dark);"></i> Enhance Content Quality & Headings
      </h4>
      <p style="font-size:0.84rem; color:var(--secondary); line-height:1.5; margin-bottom:0.75rem;">
        ${onpageIssues.length > 0 ? escapeHtml(onpageIssues[0].title) + ': ' + escapeHtml(onpageIssues[0].description) : 'Ensure clear H1->H2->H3 hierarchy and at least 300+ words per core landing page.'}
      </p>
      <div style="margin-top:auto;">
        <button class="btn btn-sm btn-outline-primary" style="width:100%; justify-content:center;" onclick="navigate('site-health')">
          <i class="fa-solid fa-heart-pulse"></i> Content Breakdown
        </button>
      </div>
    </div>

    <div class="stat-card" style="border-left: 4px solid var(--low);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="pill badge-low">STRUCTURE & SPEED</span>
        <strong style="color:var(--low); font-size:0.85rem;">Score: ${audit.schema_score || 0}/100</strong>
      </div>
      <h4 style="font-size:1rem; font-weight:700; color:var(--text-dark); margin-bottom:0.4rem;">
        <i class="fa-solid fa-code" style="color:var(--low);"></i> Structured Data & Technical Signals
      </h4>
      <p style="font-size:0.84rem; color:var(--secondary); line-height:1.5; margin-bottom:0.75rem;">
        ${techIssues.length > 0 ? escapeHtml(techIssues[0].description) : 'Deploy JSON-LD Organization, WebSite, and BreadcrumbList schemas for rich search snippet eligibility.'}
      </p>
      <div style="margin-top:auto;">
        <button class="btn btn-sm btn-outline-primary" style="width:100%; justify-content:center;" onclick="navigate('ai-intelligence')">
          <i class="fa-solid fa-wand-magic-sparkles"></i> AI Remediation Engine
        </button>
      </div>
    </div>
  `;
}

function startPollingProgress(auditId) {
  if (pollInterval) clearInterval(pollInterval);
  pollInterval = setInterval(async () => {
    try {
      const res = await fetch(`/api/audits/${auditId}/progress`);
      const data = await res.json();
      if (data.success && data.progress) {
        document.getElementById('overviewPagesCount').textContent = data.progress.pages_analyzed || 0;
        document.getElementById('overviewScoreVal').textContent = data.progress.overall_score || 0;

        if (data.progress.status === 'completed' || data.progress.status === 'partial' || data.progress.status === 'failed') {
          clearInterval(pollInterval);
          loadAuditDetails(auditId);
          loadAudits();
        }
      }
    } catch { }
  }, 2500);
}

// ─── 🎮 Full-Screen Audit Loading & Gaming Mission Controller ───────────────

let overlayStartTime = 0;
let lastProgressTime = 0;

function showAuditOverlay(urlStr, customTitle, customBadge) {
  const overlay = document.getElementById('auditOverlay');
  if (!overlay) return;

  // Navigate to dashboard if not currently there
  if (typeof navigate === 'function') {
    const dashView = document.getElementById('view-dashboard');
    if (dashView && dashView.style.display === 'none') {
      navigate('dashboard');
    }
  }

  const targetUrl = urlStr || (currentAuditData?.audit?.url) || 'Target System';
  const urlEl = document.getElementById('auditOverlayUrl');
  if (urlEl) urlEl.textContent = targetUrl;

  const titleEl = document.getElementById('auditOverlayTitle');
  if (titleEl) {
    titleEl.innerHTML = customTitle || 'SEO Audit Mission <span class="cmd-accent-text">In Progress</span>';
  }

  const fillEl = document.getElementById('auditProgressFill');
  const pctEl = document.getElementById('auditProgressPct');
  const radarPctEl = document.getElementById('radarCenterPct');
  const radarLblEl = document.getElementById('radarCenterLabel');

  if (fillEl) fillEl.style.width = '6%';
  if (pctEl) pctEl.textContent = '6%';
  if (radarPctEl) radarPctEl.textContent = '6%';
  if (radarLblEl) radarLblEl.textContent = 'INIT';

  const statusEl = document.getElementById('auditProgressStatus');
  if (statusEl) {
    statusEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="font-size:0.75rem;"></i> Initializing crawl engine...';
  }

  const curUrlEl = document.getElementById('auditCurrentUrl');
  if (curUrlEl) curUrlEl.textContent = targetUrl;

  // Reset counters
  const discEl = document.getElementById('statPagesDiscovered');
  const analEl = document.getElementById('statPagesAnalyzed');
  const issEl = document.getElementById('statIssuesFound');
  const critEl = document.getElementById('statCriticalFound');

  if (discEl) discEl.textContent = '0';
  if (analEl) analEl.textContent = '0';
  if (issEl) issEl.textContent = '0';
  if (critEl) critEl.textContent = '0';

  // Reset 8-stage mission objectives
  for (let i = 1; i <= 8; i++) {
    const el = document.getElementById(`ov-stage-${i}`);
    if (el) {
      el.className = i === 1 ? 'audit-stage-item stage-active' : 'audit-stage-item stage-pending';
      const icon = el.querySelector('.stage-icon');
      if (icon) {
        icon.innerHTML = i === 1 ? '<i class="fa-solid fa-spinner fa-spin"></i>' : '<i class="fa-solid fa-circle"></i>';
      }
    }
  }

  // Reset terminal activity feed
  const feed = document.getElementById('auditActivityFeed');
  if (feed) {
    const timeStr = new Date().toLocaleTimeString();
    feed.innerHTML = `
      <div class="activity-item act-active">
        <i class="fa-solid fa-spinner fa-spin act-icon"></i>
        <span class="act-text">[${timeStr}] Initializing mission handshake for ${escapeHtml(targetUrl)}...</span>
      </div>`;
  }

  // Reset state panels
  const activeBody = document.getElementById('auditActiveBody');
  const radar = document.getElementById('radarContainer');
  const completeState = document.getElementById('auditCompleteState');
  const failureState = document.getElementById('auditFailureState');
  const reassurance = document.getElementById('auditReassurance');

  if (activeBody) activeBody.style.display = 'block';
  if (radar) radar.style.display = 'block';
  if (completeState) completeState.classList.remove('show');
  if (failureState) failureState.classList.remove('show');
  if (reassurance) reassurance.classList.remove('show');

  overlayStartTime = Date.now();
  lastProgressTime = Date.now();

  // ── Audit Running Background State ──────────────────────────────
  document.body.classList.add('audit-running');
  _arbGenerateParticles();

  overlay.style.display = 'block';
  overlay.classList.add('show');
}

function hideAuditOverlay() {
  const overlay = document.getElementById('auditOverlay');
  if (overlay) {
    overlay.classList.remove('show');
    overlay.style.display = 'none';
  }
  document.body.style.overflow = '';
  if (auditPollId) {
    clearInterval(auditPollId);
    auditPollId = null;
  }

  // ── Remove Audit Running Background State ────────────────────────
  document.body.classList.remove('audit-running');
  _arbClearParticles();
}

/** Generate subtle floating cyan particles inside the background layer */
function _arbGenerateParticles() {
  const container = document.getElementById('arbParticles');
  if (!container) return;
  container.innerHTML = '';

  // Respect prefers-reduced-motion
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const COUNT = 28;
  for (let i = 0; i < COUNT; i++) {
    const dot = document.createElement('div');
    dot.className = 'arb-particle';

    const size = Math.random() * 2 + 2;          // 2–4 px
    const left = Math.random() * 100;             // 0–100 vw
    const top  = Math.random() * 100;             // 0–100 vh
    const dur  = (Math.random() * 8 + 6).toFixed(1); // 6–14s
    const delay = (Math.random() * 8).toFixed(1);    // 0–8s delay
    const opacity = (Math.random() * 0.35 + 0.25).toFixed(2); // 0.25–0.6

    dot.style.cssText = [
      `width:${size}px`,
      `height:${size}px`,
      `left:${left}%`,
      `top:${top}%`,
      `animation-duration:${dur}s`,
      `animation-delay:-${delay}s`,
      `opacity:${opacity}`,
      `background:rgba(56,189,248,${opacity})`
    ].join(';');

    container.appendChild(dot);
  }
}

function _arbClearParticles() {
  const container = document.getElementById('arbParticles');
  if (container) container.innerHTML = '';
}

function addActivityItem(text, type = 'active') {
  const feed = document.getElementById('auditActivityFeed');
  if (!feed) return;

  feed.querySelectorAll('.activity-item.act-active').forEach(item => {
    item.className = 'activity-item act-done';
    const icon = item.querySelector('.act-icon');
    if (icon) icon.className = 'fa-solid fa-check act-icon';
  });

  const timeStr = new Date().toLocaleTimeString();
  const iconClass = type === 'done' ? 'fa-solid fa-check' : (type === 'info' ? 'fa-solid fa-circle-info' : 'fa-solid fa-spinner fa-spin');
  const item = document.createElement('div');
  item.className = `activity-item act-${type}`;
  item.innerHTML = `<i class="${iconClass} act-icon"></i><span class="act-text">[${timeStr}] ${escapeHtml(text)}</span>`;

  feed.appendChild(item);
  while (feed.children.length > 20) {
    feed.removeChild(feed.firstChild);
  }
  feed.scrollTop = feed.scrollHeight;
}

function setOverlayStage(stageNum, text, stageLabel) {
  const statusEl = document.getElementById('auditProgressStatus');
  if (statusEl && text) {
    const isDone = stageNum > 8;
    const spinIcon = isDone
      ? '<i class="fa-solid fa-circle-check" style="color:var(--low); font-size:0.75rem;"></i>'
      : '<i class="fa-solid fa-spinner fa-spin" style="font-size:0.75rem;"></i>';
    statusEl.innerHTML = `${spinIcon} ${escapeHtml(text)}`;
  }

  const radarLbl = document.getElementById('radarCenterLabel');
  if (radarLbl && stageLabel) {
    radarLbl.textContent = stageLabel;
  }

  for (let i = 1; i <= 8; i++) {
    const el = document.getElementById(`ov-stage-${i}`);
    if (!el) continue;
    const icon = el.querySelector('.stage-icon');

    if (i < stageNum) {
      el.className = 'audit-stage-item stage-done';
      if (icon) icon.innerHTML = '<i class="fa-solid fa-check"></i>';
    } else if (i === stageNum) {
      el.className = 'audit-stage-item stage-active';
      if (icon) icon.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    } else {
      el.className = 'audit-stage-item stage-pending';
      if (icon) icon.innerHTML = '<i class="fa-solid fa-circle"></i>';
    }
  }
}

function completeAuditOverlay(auditId, score, callback) {
  if (auditPollId) {
    clearInterval(auditPollId);
    auditPollId = null;
  }

  // Ensure all 8 stages are marked as completed with checkmarks
  setOverlayStage(9, 'Audit Complete — All 8 Stages Verified', 'COMPLETE');

  const activeBody = document.getElementById('auditActiveBody');
  const radar = document.getElementById('radarContainer');
  const completeState = document.getElementById('auditCompleteState');

  if (activeBody) activeBody.style.display = 'none';
  if (radar) radar.style.display = 'none';

  const scoreNum = Math.min(100, Math.max(0, Math.round(score || 0)));
  const ring = document.getElementById('completeScoreRing');
  if (ring) ring.style.setProperty('--final-score', scoreNum);

  const numEl = document.getElementById('completeScoreNum');
  if (numEl) numEl.textContent = scoreNum;

  const gradeEl = document.getElementById('completeScoreGrade');
  if (gradeEl) {
    let grade = 'EXCELLENT';
    let gradeColor = '#10B981';
    if (scoreNum >= 85) { grade = 'GRADE: A+'; gradeColor = '#10B981'; }
    else if (scoreNum >= 75) { grade = 'GRADE: A'; gradeColor = '#10B981'; }
    else if (scoreNum >= 65) { grade = 'GRADE: B'; gradeColor = '#38BDF8'; }
    else if (scoreNum >= 50) { grade = 'GRADE: C'; gradeColor = '#F59E0B'; }
    else { grade = 'GRADE: F'; gradeColor = '#EF4444'; }

    gradeEl.textContent = grade;
    gradeEl.style.color = gradeColor;
  }

  if (completeState) completeState.classList.add('show');

  setTimeout(() => {
    hideAuditOverlay();
    if (callback) callback();
  }, 1600);
}

function failAuditOverlay(errMsg, hasPartialData, retryPayload) {
  if (auditPollId) {
    clearInterval(auditPollId);
    auditPollId = null;
  }

  const activeBody = document.getElementById('auditActiveBody');
  const radar = document.getElementById('radarContainer');
  const failureState = document.getElementById('auditFailureState');
  const msgEl = document.getElementById('auditFailureMsg');
  const partialEl = document.getElementById('auditPartialMsg');
  const retryBtn = document.getElementById('auditRetryBtn');

  if (activeBody) activeBody.style.display = 'none';
  if (radar) radar.style.display = 'none';

  if (msgEl) msgEl.textContent = errMsg || 'An error occurred during website crawl.';
  if (partialEl) partialEl.style.display = hasPartialData ? 'block' : 'none';

  if (retryBtn && retryPayload) {
    retryBtn.onclick = () => {
      createAudit(retryPayload);
    };
  }

  if (failureState) failureState.classList.add('show');
}

/**
 * Polls the backend every 2s until audit is completed or failed.
 * Updates all live UI elements strictly from real crawl progress.
 */
function pollAuditUntilComplete(auditId, maxPages, payload) {
  if (auditPollId) clearInterval(auditPollId);

  const startTime = Date.now();
  const MAX_WAIT_MS = 12 * 60 * 1000; // 12 minutes max

  let lastDiscovered = 0;
  let lastAnalyzed = 0;

  auditPollId = setInterval(async () => {
    if (Date.now() - startTime > MAX_WAIT_MS) {
      clearInterval(auditPollId);
      failAuditOverlay('Audit timed out after 12 minutes. Check your server connection.', false, payload);
      loadAudits();
      return;
    }

    const elapsedSec = Math.floor((Date.now() - startTime) / 1000);
    const reassurance = document.getElementById('auditReassurance');
    const reassuranceText = document.getElementById('auditReassuranceText');
    if (elapsedSec > 15 && reassurance) {
      reassurance.classList.add('show');
      if (elapsedSec > 40 && reassuranceText) {
        reassuranceText.textContent = `Deep crawl in progress (${elapsedSec}s elapsed) — analyzing full page signals & AI diagnostics...`;
      }
    }

    try {
      const res = await fetch(`/api/audits/${auditId}/progress`);
      const data = await res.json();
      if (!data.success || !data.progress) return;

      const p = data.progress;
      const analyzed = p.pages_analyzed || 0;
      const discovered = p.pages_discovered || analyzed;
      const issuesFound = p.issues_found || 0;
      const currentUrl = p.current_url || payload?.url || '—';

      const discEl = document.getElementById('statPagesDiscovered');
      const analEl = document.getElementById('statPagesAnalyzed');
      const issEl = document.getElementById('statIssuesFound');
      const curUrlEl = document.getElementById('auditCurrentUrl');

      if (discEl) discEl.textContent = discovered;
      if (analEl) analEl.textContent = analyzed;
      if (issEl) issEl.textContent = issuesFound;
      if (curUrlEl && currentUrl) curUrlEl.textContent = currentUrl;

      if (analyzed > lastAnalyzed) {
        addActivityItem(`Analyzed page [${analyzed}/${maxPages}]: ${currentUrl}`, 'active');
        lastAnalyzed = analyzed;
      } else if (discovered > lastDiscovered) {
        addActivityItem(`Discovered ${discovered} internal URLs from sitemap & links`, 'info');
        lastDiscovered = discovered;
      }

      // Map real stages dynamically
      let pct = 8;
      if (analyzed === 0) {
        setOverlayStage(1, 'Host Handshake & Discovery...', 'CONNECTING');
        pct = 12;
      } else if (analyzed <= 1) {
        setOverlayStage(2, 'Robots.txt & Sitemap Index Verification...', 'ROBOTS');
        pct = 22;
      } else if (analyzed < maxPages && p.status === 'crawling') {
        const crawlRatio = maxPages > 0 ? (analyzed / maxPages) : 0;
        if (crawlRatio < 0.25) {
          setOverlayStage(3, `Deep HTML Crawler [${analyzed}/${maxPages}]...`, 'CRAWLING');
        } else if (crawlRatio < 0.50) {
          setOverlayStage(4, `On-Page Meta & Headings [${analyzed}/${maxPages}]...`, 'ON-PAGE');
        } else if (crawlRatio < 0.75) {
          setOverlayStage(5, `Technical Signals & Speed [${analyzed}/${maxPages}]...`, 'TECHNICAL');
        } else {
          setOverlayStage(6, `Link Equity & Graph Mapping [${analyzed}/${maxPages}]...`, 'LINKS');
        }
        pct = Math.min(82, 22 + Math.round(crawlRatio * 60));
      } else if (p.status === 'analyzing' || (p.current_stage && p.current_stage.includes('Issue'))) {
        setOverlayStage(7, 'Running SEO Issue Detection Engine...', 'ANALYZING');
        pct = 88;
      } else if (p.current_stage && p.current_stage.includes('Score')) {
        setOverlayStage(7, 'Computing Health Scores & Compliance Rules...', 'SCORING');
        pct = 92;
      } else if (p.current_stage && p.current_stage.includes('AI') && p.current_stage !== 'AI Analysis Complete') {
        setOverlayStage(8, 'Generating AI Strategic Insights & Auto-Fixes...', 'AI NEURAL');
        pct = 96;
      }

      const fillEl = document.getElementById('auditProgressFill');
      const pctEl = document.getElementById('auditProgressPct');
      const radarPctEl = document.getElementById('radarCenterPct');

      if (fillEl) fillEl.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (radarPctEl) radarPctEl.textContent = `${pct}%`;

      if (p.status === 'failed') {
        clearInterval(auditPollId);
        failAuditOverlay(p.error_message || 'Crawl failed', analyzed > 0, payload);
        loadAudits();
      } else if (p.status === 'completed' || p.status === 'partial' || p.status === 'blocked') {
        clearInterval(auditPollId);
        setOverlayStage(9, 'Audit Complete — All 8 Stages Verified', 'COMPLETE');
        if (fillEl) fillEl.style.width = '100%';
        if (pctEl) pctEl.textContent = '100%';
        if (radarPctEl) radarPctEl.textContent = '100%';

        const finishMsg = p.status === 'partial'
          ? `Audit complete (${analyzed} pages crawled, sample limit reached). Score and AI Strategy ready.`
          : 'Audit finished! Score calculated.';
        addActivityItem(finishMsg, 'done');
        completeAuditOverlay(auditId, p.overall_score || 0, async () => {
          await loadAudits();
          switchAudit(auditId);
        });
      }
    } catch (e) {
      // Keep polling on brief network glitch
    }
  }, 2000);
}

// ─── Launch Audit Handlers ──────────────────────────────────────────────────

function setQuickUrl(url) {
  const input = document.getElementById('quickUrl');
  if (input) { input.value = url; input.focus(); }
}

async function startSampleAudit(url) {
  const input = document.getElementById('quickUrl');
  if (input) input.value = url;
  await createAudit({ url, max_pages: 25 });
}

async function handleQuickAudit(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const rawUrl = (document.getElementById('quickUrl')?.value || '').trim();
  const validation = validateAuditUrl(rawUrl, activeAuditMode, 'quickUrl');
  if (!validation.isValid) {
    return false;
  }
  const url = validation.url;

  // Auth gate: save URL, prompt login if not authenticated
  if (!authToken || !currentUser) {
    showSwalToast('Please sign in or register to launch your SEO audit.', 'info');
    openAuthModal('login', async () => {
      await createAudit({ url, max_pages: 50 });
    });
    return false;
  }
  await createAudit({ url, max_pages: 50 });
  return false;
}

async function handleFullAudit(e) {
  if (e) e.preventDefault();
  const rawUrl = (document.getElementById('modalUrl')?.value || '').trim();
  const validation = validateAuditUrl(rawUrl, activeAuditMode, 'modalUrl');
  if (!validation.isValid) {
    return;
  }
  const url = validation.url;

  const payload = {
    url,
    business_name: document.getElementById('modalBrand')?.value?.trim(),
    target_city: document.getElementById('modalLocation')?.value?.trim(),
    target_keywords: document.getElementById('modalKeywords')?.value?.trim(),
    industry: document.getElementById('modalIndustry')?.value?.trim(),
    target_audience: document.getElementById('modalAudience')?.value?.trim(),
    brand_voice: document.getElementById('modalBrandVoice')?.value?.trim(),
    competitors: document.getElementById('modalCompetitors')?.value?.trim(),
    business_goals: document.getElementById('modalGoals')?.value?.trim(),
    seo_constraints: document.getElementById('modalConstraints')?.value?.trim(),
    max_pages: parseInt(document.getElementById('modalMaxPages')?.value) || 50,
    max_depth: parseInt(document.getElementById('modalMaxDepth')?.value) || 3
  };
  closeNewAuditModal();
  await createAudit(payload);
}

async function createAudit(payload) {
  // Auth gate: require login before starting audit
  if (!authToken || !currentUser) {
    const pendingUrl = payload.url;
    showSwalToast('Authentication required to run an SEO audit.', 'info');
    openAuthModal('login', async () => {
      if (pendingUrl) {
        await createAudit({ ...payload, url: pendingUrl });
      }
    });
    return;
  }

  payload.audit_mode = payload.audit_mode || activeAuditMode;
  showAuditOverlay(payload.url);
  const maxPages = parseInt(payload.max_pages) || 50;

  try {
    const res = await fetch('/api/audits', {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include', // required for HttpOnly device cookie
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      currentAuditId = data.auditId;
      pollAuditUntilComplete(data.auditId, maxPages, payload);
    } else if (data.auditLocked) {
      // Audit already used — show locked overlay
      hideAuditOverlay();
      showSwalAlert({
        title: 'Audit Quota Completed',
        text: 'Your account includes one comprehensive SEO audit, which has already been completed. Account is locked for further audits.',
        icon: 'warning'
      });
      updateAuditStatusBanner('locked', null);
      if (currentUser) currentUser.auditStatus = 'locked';
    } else if (data.deviceBlocked) {
      hideAuditOverlay();
      showSwalAlert({
        title: 'Device Not Authorized',
        text: 'This account is linked to another device. For security reasons, the SEO Audit Tool cannot be accessed from this device.',
        icon: 'warning'
      });
      updateAuditStatusBanner('available', 'unauthorized');
    } else if (data.requireAuth) {
      hideAuditOverlay();
      openAuthModal('login', async () => { await createAudit(payload); });
    } else {
      failAuditOverlay(data.error || 'Failed to start audit', false, payload);
    }
  } catch (err) {
    failAuditOverlay('Error connecting to server: ' + err.message, false, payload);
  }
}

async function deleteAudit(id, e) {
  if (e && e.stopPropagation) e.stopPropagation();
  if (!authToken && !currentUser) {
    showSwalToast('Please sign in to manage audit history.', 'warning');
    openAuthModal('login');
    return;
  }

  const result = await showSwalConfirm({
    title: 'Delete Audit Permanently?',
    text: 'Permanently remove this audit from your workspace? All crawl history, signal snapshots, and generated recommendations will be deleted.',
    icon: 'warning',
    confirmButtonText: '<i class="fa-solid fa-trash"></i> Yes, Delete'
  });
  if (!result || !result.isConfirmed) return;

  try {
    const res = await fetch(`/api/audits/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (data.success) {
      showSwalToast('Audit deleted successfully.', 'success');
      if (currentAuditId === id) {
        currentAuditId = null;
        currentAuditData = null;
      }
      await checkAuthStatus();
      await loadAudits();
      if (currentUser && currentUser.role === 'admin') {
        try { loadAdminAudits(); loadAdminOverview(); } catch (e) {}
      }
      if (typeof loadHistoryView === 'function') {
        try { loadHistoryView(); } catch (e) {}
      }
    } else {
      showSwalAlert({
        title: 'Delete Failed',
        text: data.error || 'Failed to delete audit.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Connection Error',
      text: 'Error deleting audit: ' + err.message,
      icon: 'error'
    });
  }
}
window.deleteAudit = deleteAudit;

async function deleteCurrentAudit() {
  if (!currentAuditId) {
    showSwalToast('No audit currently selected.', 'info');
    return;
  }
  await deleteAudit(currentAuditId);
}
window.deleteCurrentAudit = deleteCurrentAudit;

function openEditAuditModal() {
  if (!currentAuditData || !currentAuditData.audit) {
    showSwalToast('Please select an audit first.', 'info');
    return;
  }
  const modal = document.getElementById('editAuditModal');
  if (!modal) return;

  const a = currentAuditData.audit;
  const urlEl = document.getElementById('editAuditUrl');
  const brandEl = document.getElementById('editAuditBrand');
  const countryEl = document.getElementById('editAuditCountry');
  const cityEl = document.getElementById('editAuditCity');
  const keywordsEl = document.getElementById('editAuditKeywords');

  if (urlEl) urlEl.value = a.url || a.domain || '';
  if (brandEl) brandEl.value = a.business_name || '';
  if (countryEl) countryEl.value = a.target_country || '';
  if (cityEl) cityEl.value = a.target_city || '';
  if (keywordsEl) keywordsEl.value = a.target_keywords || '';

  modal.classList.add('show');
}
window.openEditAuditModal = openEditAuditModal;

function closeEditAuditModal() {
  const modal = document.getElementById('editAuditModal');
  if (modal) modal.classList.remove('show');
}
window.closeEditAuditModal = closeEditAuditModal;

async function handleEditAuditSubmit(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!currentAuditId) return;

  const brand = document.getElementById('editAuditBrand')?.value?.trim() || '';
  const country = document.getElementById('editAuditCountry')?.value?.trim() || '';
  const city = document.getElementById('editAuditCity')?.value?.trim() || '';
  const keywords = document.getElementById('editAuditKeywords')?.value?.trim() || '';

  try {
    const res = await fetch(`/api/audits/${currentAuditId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        business_name: brand,
        target_country: country,
        target_city: city,
        target_keywords: keywords
      })
    });
    const data = await res.json();
    if (data.success) {
      showSwalToast('Audit details updated successfully.', 'success');
      closeEditAuditModal();
      await loadAuditDetails(currentAuditId);
      await loadAudits();
    } else {
      showSwalAlert({
        title: 'Update Failed',
        text: data.error || 'Failed to update audit details.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Connection Error',
      text: 'Error updating audit: ' + err.message,
      icon: 'error'
    });
  }
}
window.handleEditAuditSubmit = handleEditAuditSubmit;

async function rerunCurrentAudit() {
  if (!currentAuditId) {
    showSwalToast('No audit currently selected.', 'info');
    return;
  }
  await rerunAudit(currentAuditId);
}
window.rerunCurrentAudit = rerunCurrentAudit;

async function rerunAudit(auditId) {
  if (!auditId) return;

  const result = await showSwalConfirm({
    title: 'Re-run SEO Audit?',
    text: 'This will re-crawl the live website and recalculate all 11 category scores, issues, and AI recommendations.',
    icon: 'question',
    confirmButtonText: '<i class="fa-solid fa-rotate"></i> Yes, Re-run Now'
  });
  if (!result || !result.isConfirmed) return;

  try {
    const res = await fetch(`/api/audits/${auditId}/rerun`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (data.success) {
      showSwalToast('Audit re-scan initiated.', 'info');
      startPollingProgress(auditId);
      await loadAuditDetails(auditId);
    } else {
      showSwalAlert({
        title: 'Re-run Failed',
        text: data.error || 'Failed to re-run audit.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Connection Error',
      text: 'Error re-running audit: ' + err.message,
      icon: 'error'
    });
  }
}
window.rerunAudit = rerunAudit;

async function updateIssueStatus(issueId, newStatus, e) {
  if (e && e.stopPropagation) e.stopPropagation();
  if (!currentAuditId || !issueId) return;

  try {
    const res = await fetch(`/api/audits/${currentAuditId}/issues/${issueId}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      showSwalToast(`Issue marked as ${newStatus}.`, 'success');
      // Update local cache item
      if (allIssuesCache) {
        const found = allIssuesCache.find(x => String(x.id) === String(issueId));
        if (found) found.status = newStatus;
      }
      // Re-render issues list with current filters
      loadIssues();
      // Refresh audit details header issue counts
      if (currentAuditData && currentAuditData.audit) {
        currentAuditData.audit.issues_found = data.openIssuesCount;
      }
    } else {
      showSwalAlert({
        title: 'Update Failed',
        text: data.error || 'Failed to update issue status.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Connection Error',
      text: 'Error updating issue: ' + err.message,
      icon: 'error'
    });
  }
}
window.updateIssueStatus = updateIssueStatus;


// ─── Visual Charts (Bar, Pie & Line Graphs) ───────────────────────────────────

function renderCategoryChart(audit) {
  const ctx = document.getElementById('categoryScoreChart');
  if (!ctx) return;

  if (categoryChartInstance) {
    categoryChartInstance.destroy();
    categoryChartInstance = null;
  }

  const dark = isDarkMode();
  const labels = ['Technical', 'On-Page', 'Content', 'Index', 'Links', 'Images', 'Schema'];
  const values = [
    audit.technical_score || 0,
    audit.onpage_score || 0,
    audit.content_score || 0,
    audit.indexability_score || 0,
    audit.links_score || 0,
    audit.images_score || 0,
    audit.schema_score || 0
  ];

  categoryChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Category Score',
        data: values,
        backgroundColor: values.map(v => v >= 80 ? (dark ? '#34D399' : '#10B981') : (v >= 60 ? (dark ? '#38BDF8' : '#8DB4D6') : (dark ? '#F87171' : '#EF4444'))),
        borderRadius: 6,
        barThickness: 16
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          grid: { color: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(214, 230, 242, 0.7)' },
          ticks: { color: dark ? '#94A3B8' : '#64748B', font: { size: 10 } }
        },
        x: {
          grid: { display: false },
          ticks: { color: dark ? '#94A3B8' : '#64748B', font: { size: 10 } }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `Score: ${c.parsed.y}/100`
          }
        }
      }
    }
  });
}

function renderIssuePieChart(issuesCount = {}) {
  const ctx = document.getElementById('issueSeverityPieChart');
  if (!ctx) return;

  if (pieChartInstance) {
    pieChartInstance.destroy();
    pieChartInstance = null;
  }

  const dark = isDarkMode();
  const critical = issuesCount.critical || 0;
  const high = issuesCount.high || 0;
  const medium = issuesCount.medium || 0;
  const low = issuesCount.low || 0;

  const total = critical + high + medium + low;
  const hasIssues = total > 0;
  const labels = hasIssues ? ['Critical', 'High Risk', 'Medium', 'Low / Good'] : ['100% Passed'];
  const values = hasIssues ? [critical, high, medium, low] : [1];
  const bgColors = hasIssues ? ['#EF4444', '#F97316', '#D97706', '#10B981'] : ['#10B981'];

  pieChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: bgColors,
        borderWidth: 2,
        borderColor: dark ? '#131D31' : '#FFFFFF',
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            padding: 8,
            font: { size: 10, weight: '600' },
            color: dark ? '#E2E8F0' : '#1E293B'
          }
        },
        tooltip: {
          callbacks: {
            label: (c) => hasIssues ? ` ${c.label}: ${c.raw} issues` : ' All checks passed'
          }
        }
      }
    }
  });
}

function renderSignalTrendLineChart(audit) {
  const ctx = document.getElementById('signalTrendLineChart');
  if (!ctx) return;

  if (lineChartInstance) {
    lineChartInstance.destroy();
    lineChartInstance = null;
  }

  const dark = isDarkMode();
  const labels = ['Technical', 'On-Page', 'Content', 'Index', 'Links', 'Speed', 'Schema', 'Images', 'Access', 'Security', 'AI GEO'];
  const values = [
    audit.technical_score ?? 0,
    audit.onpage_score ?? 0,
    audit.content_score ?? 0,
    audit.indexability_score ?? 0,
    audit.links_score ?? 0,
    audit.performance_score ?? 0,
    audit.schema_score ?? 0,
    audit.images_score ?? 0,
    audit.accessibility_score ?? 0,
    audit.security_score ?? 0,
    audit.ai_search_score ?? 0
  ];
  const benchmarkValues = [85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85];

  lineChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Site Score',
          data: values,
          borderColor: dark ? '#38BDF8' : '#5A87AE',
          backgroundColor: dark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(141, 180, 214, 0.2)',
          borderWidth: 2.5,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointBackgroundColor: dark ? '#38BDF8' : '#5A87AE',
          pointBorderColor: dark ? '#131D31' : '#FFFFFF',
          pointBorderWidth: 1.5
        },
        {
          label: 'Optimal (85)',
          data: benchmarkValues,
          borderColor: '#10B981',
          borderDash: [4, 4],
          borderWidth: 1.5,
          fill: false,
          pointRadius: 0,
          tension: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          grid: { color: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(214, 230, 242, 0.7)' },
          ticks: { color: dark ? '#94A3B8' : '#64748B', font: { size: 10 } }
        },
        x: {
          grid: { display: false },
          ticks: { color: dark ? '#94A3B8' : '#64748B', font: { size: 10 } }
        }
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 10,
            padding: 6,
            font: { size: 10 },
            color: dark ? '#94A3B8' : '#64748B'
          }
        },
        tooltip: {
          callbacks: {
            label: (c) => `${c.dataset.label}: ${c.parsed.y}/100`
          }
        }
      }
    }
  });
}

function renderTechnicalSignals(audit) {
  const container = document.getElementById('technicalSignalsList');
  if (!container) return;

  const signals = [
    { key: 'technical', name: 'Technical & Crawlability', score: audit.technical_score ?? 0, icon: 'fa-server' },
    { key: 'onpage', name: 'On-Page Metadata', score: audit.onpage_score ?? 0, icon: 'fa-tags' },
    { key: 'content', name: 'Content Quality & Depth', score: audit.content_score ?? 0, icon: 'fa-align-left' },
    { key: 'indexability', name: 'Search Engine Indexability', score: audit.indexability_score ?? 0, icon: 'fa-magnifying-glass' },
    { key: 'links', name: 'Internal Link Equity', score: audit.links_score ?? 0, icon: 'fa-diagram-project' },
    { key: 'performance', name: 'Performance & Speed', score: audit.performance_score ?? 0, icon: 'fa-gauge-high' },
    { key: 'schema', name: 'Schema Structured Data', score: audit.schema_score ?? 0, icon: 'fa-code' },
    { key: 'images', name: 'Image SEO & Alt Text', score: audit.images_score ?? 0, icon: 'fa-image' },
    { key: 'accessibility', name: 'Accessibility & Forms', score: audit.accessibility_score ?? 0, icon: 'fa-universal-access' },
    { key: 'security', name: 'Security & HTTPS Headers', score: audit.security_score ?? 0, icon: 'fa-shield-halved' },
    { key: 'aiSearch', name: 'AI Search & GEO Readiness', score: audit.ai_search_score ?? 0, icon: 'fa-brain' }
  ];

  container.innerHTML = signals.map(s => {
    const color = s.score >= 80 ? 'var(--low)' : (s.score >= 60 ? 'var(--primary-dark)' : 'var(--critical)');
    const safeName = s.name.split("'").join("\\'");
    return `
      <div class="technical-signal-item" onclick="openCategoryModal('${s.key}', '${safeName}', ${s.score})" style="cursor:pointer; padding:0.75rem 1rem; border-radius:8px; border:1px solid var(--border); background:var(--card-bg); transition:all 0.2s ease;" onmouseenter="this.style.borderColor='var(--primary-dark)'; this.style.transform='translateY(-1px)'" onmouseleave="this.style.borderColor='var(--border)'; this.style.transform='none'">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.85rem; margin-bottom:0.4rem;">
          <span><i class="fa-solid ${s.icon}" style="width:20px; color:var(--primary-dark);"></i> <strong>${s.name}</strong></span>
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <strong style="color:${color};">${s.score}/100</strong>
            <i class="fa-solid fa-chevron-right" style="font-size:0.75rem; color:var(--secondary);"></i>
          </div>
        </div>
        <div style="height:8px; background:var(--primary-light); border-radius:999px; overflow:hidden;">
          <div style="width:${s.score}%; height:100%; background:${color}; transition:width 0.6s ease;"></div>
        </div>
      </div>`;
  }).join('');
}

let currentModalCategory = null;

async function openCategoryModal(categoryKey, categoryName, categoryScore) {
  currentModalCategory = categoryKey;
  const modal = document.getElementById('categoryDetailModal');
  if (!modal) return;

  const titleEl = document.getElementById('catModalTitle');
  const scoreEl = document.getElementById('catModalScore');
  const statusEl = document.getElementById('catModalStatusBadge');
  const critEl = document.getElementById('catModalCritCount');
  const highEl = document.getElementById('catModalHighCount');
  const medEl = document.getElementById('catModalMedCount');
  const lowEl = document.getElementById('catModalLowCount');
  const listEl = document.getElementById('catModalIssuesList');

  if (titleEl) titleEl.textContent = categoryName;
  if (scoreEl) scoreEl.textContent = `${categoryScore || 0}/100`;

  const score = categoryScore || 0;
  if (statusEl) {
    if (score >= 85) {
      statusEl.className = 'pill badge-low';
      statusEl.textContent = 'OPTIMAL';
    } else if (score >= 70) {
      statusEl.className = 'pill badge-info';
      statusEl.textContent = 'ACCEPTABLE';
    } else {
      statusEl.className = 'pill badge-critical';
      statusEl.textContent = 'ATTENTION NEEDED';
    }
  }

  // Filter issues for this category from memory cache
  let issues = (allIssuesCache || []).filter(i => (i.category || '').toLowerCase() === (categoryKey || '').toLowerCase());

  if (issues.length === 0 && currentAuditId) {
    try {
      const res = await fetch(`/api/audits/${currentAuditId}/issues?category=${encodeURIComponent(categoryKey)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.issues)) {
        issues = data.issues;
      }
    } catch (e) {
      console.warn('Could not fetch category issues:', e);
    }
  }

  const critCount = issues.filter(i => i.severity === 'critical').length;
  const highCount = issues.filter(i => i.severity === 'high').length;
  const medCount = issues.filter(i => i.severity === 'medium').length;
  const lowCount = issues.filter(i => i.severity === 'low' || i.severity === 'info').length;

  if (critEl) critEl.textContent = critCount;
  if (highEl) highEl.textContent = highCount;
  if (medEl) medEl.textContent = medCount;
  if (lowEl) lowEl.textContent = lowCount;

  if (listEl) {
    if (issues.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center; padding: 2rem; color: var(--secondary);">
          <i class="fa-solid fa-circle-check" style="font-size: 2rem; color: var(--low); margin-bottom: 0.5rem; display: block;"></i>
          <strong style="color: var(--text-dark);">Zero Flaws Detected</strong>
          <p style="margin: 0.25rem 0 0; font-size: 0.85rem;">All monitored ${escapeHtml(categoryName)} signals are performing within healthy parameters.</p>
        </div>`;
    } else {
      listEl.innerHTML = issues.map(issue => {
        const sevClass = issue.severity === 'critical' ? 'badge-critical' : (issue.severity === 'high' ? 'badge-high' : 'badge-info');
        return `
          <div style="border: 1px solid var(--border); border-radius: 8px; padding: 0.85rem; background: var(--card-bg);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.35rem;">
              <span class="pill ${sevClass}" style="text-transform: uppercase; font-size: 0.7rem;">${issue.severity}</span>
              <small style="color: var(--secondary); word-break: break-all;">${escapeHtml(issue.page_url || 'Domain Global')}</small>
            </div>
            <strong style="font-size: 0.9rem; color: var(--text-dark); display: block; margin-bottom: 0.35rem;">${escapeHtml(issue.title)}</strong>
            <p style="font-size: 0.82rem; color: var(--text-muted); margin: 0 0 0.5rem; line-height: 1.4;">${escapeHtml(issue.description || '')}</p>
            <div style="background: rgba(141, 180, 214, 0.12); padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.8rem; color: var(--primary-dark);">
              <strong><i class="fa-solid fa-wrench"></i> Recommended Fix:</strong> ${escapeHtml(issue.recommendation || 'Follow technical SEO best practices')}
            </div>
          </div>`;
      }).join('');
    }
  }

  modal.classList.add('show');
}

function closeCategoryModal() {
  const modal = document.getElementById('categoryDetailModal');
  if (modal) modal.classList.remove('show');
}

function filterIssuesByCategoryFromModal() {
  closeCategoryModal();
  if (currentModalCategory) {
    navigate('issues-engine');
    const select = document.getElementById('issueCategoryFilter');
    if (select) {
      select.value = currentModalCategory;
      filterIssues();
    }
  }
}

/**
 * Score Transparency Panel — shows exactly how the overall score was computed.
 * Data-driven: uses API scoreBreakdown object. Shows "N/A" when data unavailable.
 */
function renderScoreTransparency(audit, scoreBreakdown) {
  const container = document.getElementById('scoreTransparencyContainer');
  if (!container) return;

  const bd = scoreBreakdown || {};

  const getPerfSource = (src) => {
    if (!src || src === 'unavailable') return '<span style="color:var(--secondary); font-size:0.75rem;">No data</span>';
    if (src.startsWith('response_time')) {
      const ms = src.match(/(\d+)ms/);
      return `<span style="color:var(--primary-dark); font-size:0.75rem;"><i class="fa-solid fa-stopwatch"></i> Measured (avg ${ms ? ms[1] : '?'}ms)</span>`;
    }
    return '<span style="color:var(--low); font-size:0.75rem;"><i class="fa-solid fa-gauge-high"></i> PageSpeed API</span>';
  };

  const categories = [
    { key: 'technical', label: 'Technical SEO', icon: 'fa-server' },
    { key: 'onpage', label: 'On-Page Metadata', icon: 'fa-tags' },
    { key: 'content', label: 'Content Quality', icon: 'fa-align-left' },
    { key: 'indexability', label: 'Indexability', icon: 'fa-magnifying-glass' },
    { key: 'links', label: 'Internal Links', icon: 'fa-diagram-project' },
    { key: 'performance', label: 'Performance & Speed', icon: 'fa-gauge-high' },
    { key: 'schema', label: 'Schema Markup', icon: 'fa-code' },
    { key: 'images', label: 'Image SEO', icon: 'fa-image' },
    { key: 'accessibility', label: 'Accessibility', icon: 'fa-universal-access' },
    { key: 'security', label: 'Security & Headers', icon: 'fa-shield-halved' },
    { key: 'aiSearch', label: 'AI Search & GEO', icon: 'fa-brain' }
  ];

  container.innerHTML = `
    <div style="overflow-x:auto;">
      <table style="width:100%; border-collapse:collapse; font-size:0.82rem;">
        <thead>
          <tr style="border-bottom:2px solid var(--border); color:var(--secondary);">
            <th style="text-align:left; padding:0.5rem;">Category</th>
            <th style="text-align:center; padding:0.5rem;">Weight</th>
            <th style="text-align:center; padding:0.5rem;">Score</th>
            <th style="text-align:center; padding:0.5rem;">Weighted</th>
            <th style="text-align:left; padding:0.5rem;">Data Source</th>
          </tr>
        </thead>
        <tbody>
          ${categories.map(cat => {
    const catData = bd[cat.key] || {};
    const score = catData.score;
    const weight = catData.weight || audit[`${cat.key === 'onpage' ? 'onpage' : cat.key}_score`] != null ? (catData.weight || '—') : '—';
    const isPerf = cat.key === 'performance';
    const scoreDisplay = score == null ? '<span style="color:var(--secondary);">N/A</span>' : `<strong style="color:${score >= 80 ? 'var(--low)' : score >= 60 ? 'var(--high)' : 'var(--critical)'};">${score}</strong>`;
    const weightedDisplay = catData.weighted == null ? '<span style="color:var(--secondary);">—</span>' : `<strong>${catData.weighted}</strong>`;
    const source = isPerf ? getPerfSource(catData.source || audit.perf_score_source) : '<span style="color:var(--secondary); font-size:0.75rem;">Crawl data</span>';
    return `
              <tr style="border-bottom:1px solid var(--border);">
                <td style="padding:0.45rem 0.5rem;"><i class="fa-solid ${cat.icon}" style="color:var(--primary-dark); margin-right:0.4rem;"></i>${cat.label}</td>
                <td style="text-align:center; padding:0.45rem 0.5rem;">${catData.weight || weight}%</td>
                <td style="text-align:center; padding:0.45rem 0.5rem;">${scoreDisplay}/100</td>
                <td style="text-align:center; padding:0.45rem 0.5rem;">${weightedDisplay}</td>
                <td style="padding:0.45rem 0.5rem;">${source}</td>
              </tr>`;
  }).join('')}
        </tbody>
        <tfoot>
          <tr style="border-top:2px solid var(--border); background:var(--bg);">
            <td style="padding:0.5rem; font-weight:700; color:var(--text-dark);" colspan="2">Overall Score</td>
            <td style="text-align:center; padding:0.5rem;"><strong style="font-size:1.1rem; color:var(--primary-dark);">${audit.overall_score != null ? audit.overall_score + '/100' : '--'}</strong></td>
            <td colspan="2" style="padding:0.5rem; color:var(--secondary); font-size:0.75rem;">
              ${audit.overall_score == null ? '⚠ SEO score unavailable — insufficient crawl data' : (bd.performance?.score == null ? '⚠ Performance excluded from weighted average (no data)' : 'All categories included in weighted average')}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>`;
}


// ─── Semrush & Seobility Style Deep Audit Inspection Renderers ───────────

function switchSerpView(view) {
  const box = document.getElementById('serpBox');
  const dTab = document.getElementById('serpTabDesktop');
  const mTab = document.getElementById('serpTabMobile');
  if (!box) return;

  if (view === 'mobile') {
    box.classList.add('serp-mobile-frame');
    if (mTab) mTab.classList.add('active');
    if (dTab) dTab.classList.remove('active');
  } else {
    box.classList.remove('serp-mobile-frame');
    if (dTab) dTab.classList.add('active');
    if (mTab) mTab.classList.remove('active');
  }
}

function renderSerpPreview(page, audit) {
  if (!page) return;

  const title = page.page_title || audit?.domain || 'Website Home Page';
  const desc = page.meta_description || 'No meta description tag was found on this webpage. Search engines will extract a snippet of text from the page body.';
  const url = page.url || audit?.url || 'https://example.com';
  const domain = audit?.domain || (page?.url ? new URL(page.url).hostname : 'example.com');
  const brand = audit?.business_name || domain.replace(/^www\./, '').split('.')[0];

  const siteNameEl = document.getElementById('serpSiteName');
  if (siteNameEl) siteNameEl.textContent = brand.charAt(0).toUpperCase() + brand.slice(1);

  const urlEl = document.getElementById('serpUrlDisplay');
  if (urlEl) urlEl.textContent = url;

  const titleEl = document.getElementById('serpTitleDisplay');
  if (titleEl) titleEl.textContent = title;

  const descEl = document.getElementById('serpDescDisplay');
  if (descEl) descEl.textContent = desc;

  // Title gauge (optimal 50-60 chars)
  const titleLen = title.length;
  const titleGaugeEl = document.getElementById('serpTitleLenGauge');
  const titleBarEl = document.getElementById('serpTitleBar');
  if (titleGaugeEl) {
    titleGaugeEl.textContent = `${titleLen} / 60 chars`;
    titleGaugeEl.style.color = (titleLen >= 45 && titleLen <= 65) ? 'var(--low)' : 'var(--high)';
  }
  if (titleBarEl) {
    const titlePct = Math.min(100, Math.round((titleLen / 60) * 100));
    titleBarEl.style.width = `${titlePct}%`;
    titleBarEl.style.background = (titleLen >= 45 && titleLen <= 65) ? 'var(--low)' : (titleLen < 45 ? 'var(--high)' : 'var(--critical)');
  }

  // Desc gauge (optimal 120-160 chars)
  const descLen = page.meta_description ? page.meta_description.length : 0;
  const descGaugeEl = document.getElementById('serpDescLenGauge');
  const descBarEl = document.getElementById('serpDescBar');
  if (descGaugeEl) {
    descGaugeEl.textContent = `${descLen} / 160 chars`;
    descGaugeEl.style.color = (descLen >= 110 && descLen <= 165) ? 'var(--low)' : (descLen === 0 ? 'var(--critical)' : 'var(--high)');
  }
  if (descBarEl) {
    const descPct = Math.min(100, Math.round((descLen / 160) * 100));
    descBarEl.style.width = `${descPct}%`;
    descBarEl.style.background = (descLen >= 110 && descLen <= 165) ? 'var(--low)' : (descLen === 0 ? 'var(--critical)' : 'var(--high)');
  }
}

function renderHeadingsTree(page) {
  const container = document.getElementById('overviewHeadingsTree');
  const badge = document.getElementById('headingsCountBadge');
  if (!container) return;

  const h1 = page?.h1;
  let h2s = [];
  let h3s = [];
  try { h2s = JSON.parse(page?.h2_tags || '[]'); } catch { }
  try { h3s = JSON.parse(page?.h3_tags || '[]'); } catch { }

  const totalHeadings = (h1 ? 1 : 0) + h2s.length + h3s.length;
  if (badge) badge.textContent = `${totalHeadings} Headings Found`;

  if (totalHeadings === 0) {
    container.innerHTML = `
      <div style="color:var(--critical); font-size:0.85rem; padding:1.25rem; text-align:center;">
        <i class="fa-solid fa-triangle-exclamation" style="font-size:1.5rem; margin-bottom:0.5rem; display:block;"></i>
        <strong>Missing Heading Structure</strong>
        <p style="margin-top:0.25rem; font-size:0.8rem; color:var(--secondary);">No H1, H2, or H3 tags found on this page. Add an H1 and section H2s for semantic SEO.</p>
      </div>`;
    return;
  }

  let html = '';
  if (h1) {
    html += `
      <div class="heading-node heading-node-h1">
        <span class="pill badge-primary" style="font-size:0.7rem; padding:0.1rem 0.4rem;">H1</span>
        <strong style="color:var(--text-dark);">${escapeHtml(h1)}</strong>
        <i class="fa-solid fa-circle-check" style="color:var(--low); margin-left:auto;"></i>
      </div>`;
  } else {
    html += `
      <div class="heading-node" style="border-left:3px solid var(--critical); background:var(--critical-bg);">
        <span class="pill badge-critical" style="font-size:0.7rem;">H1</span>
        <strong style="color:var(--critical);">Missing H1 Tag (Critical Issue)</strong>
      </div>`;
  }

  h2s.slice(0, 8).forEach(h2 => {
    html += `
      <div class="heading-node heading-node-h2">
        <span class="pill badge-info" style="font-size:0.7rem; padding:0.1rem 0.4rem;">H2</span>
        <span>${escapeHtml(h2)}</span>
      </div>`;
  });

  h3s.slice(0, 6).forEach(h3 => {
    html += `
      <div class="heading-node heading-node-h3">
        <span class="pill" style="font-size:0.7rem; padding:0.1rem 0.4rem; background:var(--surface-alt); color:var(--secondary); border:1px solid var(--border);">H3</span>
        <span>${escapeHtml(h3)}</span>
      </div>`;
  });

  container.innerHTML = html;
}

function renderKeywordDensity(page, audit) {
  const tbody = document.getElementById('overviewKeywordTbody');
  if (!tbody) return;

  const title = (page?.page_title || '').toLowerCase();
  const h1 = (page?.h1 || '').toLowerCase();
  const desc = (page?.meta_description || '').toLowerCase();

  const textPool = `${title} ${h1} ${desc} ${audit?.target_keywords || ''}`;
  const rawWords = textPool
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3 && !['this', 'that', 'with', 'from', 'your', 'have', 'more', 'page', 'site', 'home'].includes(w));

  const counts = {};
  rawWords.forEach(w => counts[w] = (counts[w] || 0) + 1);

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);

  if (sorted.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--secondary); padding:1rem;">Insufficient body text for keyword density.</td></tr>';
    return;
  }

  const total = rawWords.length || 1;
  tbody.innerHTML = sorted.map(([word, count]) => {
    const density = ((count / total) * 100).toFixed(1);
    const inTitle = title.includes(word);
    const inH1 = h1.includes(word);
    const statusBadges = [];
    if (inTitle) statusBadges.push('<span class="pill badge-low" style="font-size:0.7rem;">Title</span>');
    if (inH1) statusBadges.push('<span class="pill badge-primary" style="font-size:0.7rem;">H1</span>');
    if (!inTitle && !inH1) statusBadges.push('<span class="pill" style="font-size:0.7rem; background:var(--surface-alt); color:var(--secondary); border:1px solid var(--border);">Body only</span>');

    return `
      <tr>
        <td><strong>${escapeHtml(word)}</strong></td>
        <td><span class="pill badge-info">${count}x</span></td>
        <td><strong>${density}%</strong></td>
        <td><div style="display:flex; gap:0.25rem; flex-wrap:wrap;">${statusBadges.join(' ')}</div></td>
      </tr>`;
  }).join('');
}

function renderSocialPreview(page, audit) {
  let og = {};
  try { og = JSON.parse(page?.open_graph || '{}'); } catch { }

  const domain = audit?.domain || (page?.url ? new URL(page.url).hostname : 'example.com');
  const title = og.title || page?.page_title || `${domain} — Official Website`;
  const desc = og.description || page?.meta_description || 'Explore services, products, and articles on our official website.';
  const image = og.image;

  const domainEl = document.getElementById('ogPreviewDomain');
  const titleEl = document.getElementById('ogPreviewTitle');
  const descEl = document.getElementById('ogPreviewDesc');
  const imgEl = document.getElementById('ogPreviewImage');

  if (domainEl) domainEl.textContent = domain.toUpperCase();
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;
  if (imgEl) {
    if (image && image.startsWith('http')) {
      imgEl.innerHTML = `<img src="${escapeHtml(image)}" alt="OG" style="width:100%; height:180px; object-fit:cover;">`;
    } else {
      imgEl.innerHTML = '<div style="display:flex; flex-direction:column; align-items:center; gap:0.35rem; color:#8A8D91;"><i class="fa-solid fa-image" style="font-size:2rem;"></i><span style="font-size:0.75rem;">No og:image specified</span></div>';
    }
  }
}

async function loadAIInsights() {
  if (!currentAuditId) return;

  // Show skeleton while loading
  const summaryEl = document.getElementById('aiExecutiveSummaryContent');
  const qwGrid = document.getElementById('quickWinsGrid');
  const matrixList = document.getElementById('aiPriorityMatrixList');
  if (summaryEl) summaryEl.innerHTML = '<div class="skeleton-block" style="height:120px;"></div>';
  if (qwGrid) qwGrid.innerHTML = '<div class="skeleton-block"></div><div class="skeleton-block"></div><div class="skeleton-block"></div>';

  try {
    const res = await fetch(`/api/ai/insights/${currentAuditId}`);
    const data = await res.json();
    if (!data.success) return;

    const insights = data.insights;

    // No AI key configured or no insights yet
    if (insights.length === 0) {
      if (summaryEl) summaryEl.innerHTML = `
        <div style="text-align:center; padding:2rem; color:var(--secondary);">
          <i class="fa-solid fa-key" style="font-size:2.5rem; color:var(--primary); margin-bottom:1rem; display:block;"></i>
          <strong style="color:var(--text-dark); font-size:1.05rem; display:block; margin-bottom:0.5rem;">No AI Analysis Yet</strong>
          <p style="font-size:0.88rem; line-height:1.6; max-width:500px; margin:0 auto 1.25rem;">
            Configure an AI provider in Settings (OpenAI, Anthropic, or Gemini) then click <strong>Run AI Analysis</strong> in the top bar.
          </p>
          <button class="btn btn-primary btn-sm" onclick="navigate('settings')"><i class="fa-solid fa-sliders"></i> Configure AI Provider</button>
        </div>`;
      if (qwGrid) qwGrid.innerHTML = '<p style="color:var(--secondary); grid-column:1/-1; padding:1rem; text-align:center;">Run AI analysis to see quick wins.</p>';
      if (matrixList) matrixList.innerHTML = '<p style="color:var(--secondary); padding:1rem; text-align:center;">Run AI analysis to see priority matrix.</p>';
      return;
    }

    // 1. Pre-Deployment Check Badge
    const deploy = insights.find(i => i.insight_type === 'deployment_check');
    if (deploy) {
      const banner = document.getElementById('deploymentGateBanner');
      const badge = document.getElementById('deploymentVerdictBadge');
      const title = document.getElementById('deploymentGateTitle');
      const desc = document.getElementById('deploymentGateDesc');

      const isSafe = deploy.detail.status_code === 'green';
      const isWarn = deploy.detail.status_code === 'yellow';

      badge.className = `pill ${isSafe ? 'badge-low' : (isWarn ? 'badge-medium' : 'badge-critical')}`;
      badge.innerHTML = `<i class="fa-solid ${isSafe ? 'fa-circle-check' : 'fa-shield-halved'}"></i> ${escapeHtml(deploy.detail.verdict || '')}`;
      title.textContent = deploy.title;
      desc.textContent = deploy.summary;
    }

    // 2. Executive Summary
    const exec = insights.find(i => i.insight_type === 'executive_summary');
    if (exec) {
      if (summaryEl) summaryEl.innerHTML = (typeof DOMPurify !== 'undefined' ? DOMPurify.sanitize(marked.parse(exec.summary)) : marked.parse(exec.summary));
    } else {
      if (summaryEl) summaryEl.innerHTML = '<p style="color:var(--secondary);">Executive summary not yet generated. Run AI Analysis.</p>';
    }

    // 3. Quick-Wins
    const quickWins = insights.filter(i => i.quick_win === 1);
    if (qwGrid) {
      if (quickWins.length > 0) {
        qwGrid.innerHTML = quickWins.map(qw => `
          <div class="stat-card" style="border-left:4px solid var(--primary);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
              <span class="pill badge-info">QUICK WIN</span>
              <small style="color:var(--secondary); font-weight:600;"><i class="fa-solid fa-clock"></i> ${escapeHtml((qw.effort_level || 'low').toUpperCase())} EFFORT</small>
            </div>
            <h4 style="font-size:1.05rem; font-weight:700; margin-bottom:0.4rem; color:var(--text-dark);">${escapeHtml(qw.title.replace('Quick Win: ', ''))}</h4>
            <p style="font-size:0.85rem; color:var(--secondary); line-height:1.5; margin-bottom:0.75rem;">${escapeHtml(qw.summary)}</p>
            <div style="font-size:0.82rem; background:var(--bg); padding:0.7rem; border-radius:6px; border:1px solid var(--border);">
              <strong style="color:var(--primary-dark);">Recommended Action:</strong> ${escapeHtml(qw.recommendation || '')}
            </div>
          </div>`).join('');
      } else {
        qwGrid.innerHTML = '<p style="color:var(--secondary); grid-column:1/-1; padding:1rem;">No immediate quick wins detected. Review the full issues engine.</p>';
      }
    }

    // 4. AI Multi-Factor Priority Matrix
    const priorityItems = insights.filter(i => i.insight_type === 'issue_explanation');
    if (matrixList) {
      if (priorityItems.length > 0) {
        matrixList.innerHTML = priorityItems.map(item => `
          <div class="card" style="margin-bottom:0; background:var(--surface); border-left:4px solid ${item.priority === 'critical' ? 'var(--critical)' : (item.priority === 'high' ? 'var(--high)' : 'var(--medium)')};">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.75rem;">
              <div style="display:flex; align-items:center; gap:0.5rem;">
                <span class="pill badge-${item.priority}">${escapeHtml((item.priority || '').toUpperCase())} PRIORITY</span>
                <strong style="font-size:1.1rem; color:var(--text-dark);">${escapeHtml(item.title.replace('AI Issue Analysis: ', ''))}</strong>
              </div>
              <span class="stat-sub" style="font-weight:600;"><i class="fa-solid fa-shield"></i> Confidence: ${((item.confidence || 0) * 100).toFixed(0)}%</span>
            </div>
            <p style="color:var(--text); font-size:0.9rem; margin-bottom:0.5rem; line-height:1.5;">${escapeHtml(item.summary)}</p>
            <p style="color:var(--secondary); font-size:0.85rem; margin-bottom:0.75rem;"><strong>Why it matters:</strong> ${escapeHtml(item.detail?.why_it_matters || '')}</p>
            ${item.fix_code ? `<pre><code>${escapeHtml(item.fix_code)}</code></pre>` : ''}
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.75rem; padding-top:0.75rem; border-top:1px solid var(--border);">
              <small style="color:var(--secondary);"><i class="fa-solid fa-code" style="color:var(--primary-dark);"></i> <strong>Dev Action:</strong> ${escapeHtml(item.developer_action || '')}</small>
              <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-sm btn-secondary" onclick="updateInsightStatus(${item.id}, 'accepted')"><i class="fa-solid fa-check"></i> Accept</button>
                <button class="btn btn-sm btn-primary" onclick="updateInsightStatus(${item.id}, 'completed')"><i class="fa-solid fa-circle-check"></i> Mark Done</button>
              </div>
            </div>
          </div>`).join('');
      } else {
        matrixList.innerHTML = '<p style="color:var(--secondary); padding:1rem; text-align:center;">No priority issues found in this analysis.</p>';
      }
    }

    // 5. 30/60/90 Day Roadmap
    const roadmap = insights.find(i => i.insight_type === 'roadmap_plan');
    const rmContainer = document.getElementById('aiRoadmapContainer');
    if (roadmap && roadmap.detail && rmContainer) {
      const p = roadmap.detail;
      rmContainer.innerHTML = `
        <div class="stat-card" style="border-top:4px solid var(--primary);">
          <h4 style="color:var(--primary-dark); margin-bottom:0.75rem;"><i class="fa-solid fa-1"></i> Phase 1 (Days 1–30)</h4>
          <strong style="font-size:0.9rem; color:var(--text-dark);">Technical Foundations & Crawl Blockers</strong>
          <ul style="margin-top:0.75rem; padding-left:1.2rem; font-size:0.85rem; color:var(--secondary); line-height:1.6;">
            ${(p.first_30_days || []).map(li => `<li>${escapeHtml(li)}</li>`).join('')}
          </ul>
        </div>
        <div class="stat-card" style="border-top:4px solid var(--primary-dark);">
          <h4 style="color:var(--primary-dark); margin-bottom:0.75rem;"><i class="fa-solid fa-2"></i> Phase 2 (Days 31–60)</h4>
          <strong style="font-size:0.9rem; color:var(--text-dark);">On-Page, Schema & Internal Links</strong>
          <ul style="margin-top:0.75rem; padding-left:1.2rem; font-size:0.85rem; color:var(--secondary); line-height:1.6;">
            ${(p.days_31_60 || []).map(li => `<li>${escapeHtml(li)}</li>`).join('')}
          </ul>
        </div>
        <div class="stat-card" style="border-top:4px solid var(--low);">
          <h4 style="color:var(--low); margin-bottom:0.75rem;"><i class="fa-solid fa-3"></i> Phase 3 (Days 61–90)</h4>
          <strong style="font-size:0.9rem; color:var(--text-dark);">Content Expansion & Authority</strong>
          <ul style="margin-top:0.75rem; padding-left:1.2rem; font-size:0.85rem; color:var(--secondary); line-height:1.6;">
            ${(p.days_61_90 || []).map(li => `<li>${escapeHtml(li)}</li>`).join('')}
          </ul>
        </div>`;
    } else if (rmContainer) {
      rmContainer.innerHTML = '<p style="color:var(--secondary); padding:1rem; grid-column:1/-1; text-align:center;">Run AI analysis to generate the strategic roadmap.</p>';
    }
  } catch (err) {
    console.error('Error loading AI insights:', err);
    const summaryEl = document.getElementById('aiExecutiveSummaryContent');
    if (summaryEl) summaryEl.innerHTML = '<p style="color:var(--critical);">Error loading AI insights. Please try again.</p>';
  } finally {
    // Load deterministic Rank Math benchmark additions (independent of third-party AI keys)
    loadLlmsTxtPreview();
    loadLinkOpportunities();
  }
}

// ─── Rank Math Benchmark: llms.txt Proposal Generator & Validator ─────────────
async function loadLlmsTxtPreview() {
  if (!currentAuditId) return;
  const codeBlock = document.getElementById('llmsTxtCodeBlock');
  const badge = document.getElementById('llmsTxtValidationBadge');
  if (codeBlock) codeBlock.textContent = 'Generating compliant llms.txt from real crawled pages...';

  try {
    const res = await fetch(`/api/audits/${currentAuditId}/llms-txt`);
    const data = await res.json();
    if (!data.success) {
      if (codeBlock) codeBlock.textContent = 'Notice: ' + (data.error || 'Failed to generate llms.txt');
      return;
    }

    if (codeBlock) codeBlock.textContent = data.rawMarkdown || '';
    if (badge && data.validation) {
      const isVal = data.validation.status === 'Valid';
      badge.innerHTML = `<span class="pill ${isVal ? 'badge-low' : 'badge-medium'}"><i class="fa-solid ${isVal ? 'fa-check' : 'fa-triangle-exclamation'}"></i> Validation Status: ${escapeHtml(data.validation.status)} (${data.pageCount} Pages Tracked)</span>`;
    }
  } catch (err) {
    if (codeBlock) codeBlock.textContent = 'Error connecting to llms.txt endpoint.';
  }
}

function downloadLlmsTxtRaw() {
  if (!currentAuditId) {
    showToast('Please select an active audit first.', 'warning');
    return;
  }
  window.open(`/api/audits/${currentAuditId}/llms.txt`, '_blank');
}

// ─── Rank Math Benchmark: Contextual Internal Link Opportunities ──────────────
async function loadLinkOpportunities() {
  if (!currentAuditId) return;
  const tbody = document.getElementById('linkOpportunitiesTbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.5rem;">Analyzing link equity and topic mentions...</td></tr>';

  try {
    const res = await fetch(`/api/audits/${currentAuditId}/link-opportunities`);
    const data = await res.json();
    if (!data.success || !data.opportunities || data.opportunities.length === 0) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--secondary);">No link opportunities found or audit has fewer than 2 pages.</td></tr>';
      return;
    }

    if (tbody) {
      tbody.innerHTML = data.opportunities.slice(0, 20).map(o => `
        <tr>
          <td><small style="color:var(--text-dark); display:block; font-weight:600;">${escapeHtml(o.sourceTitle || 'Page')}</small><span style="color:var(--secondary); font-size:0.75rem;">${escapeHtml(o.sourceUrl)}</span></td>
          <td><small style="color:var(--text-dark); display:block; font-weight:600;">${escapeHtml(o.targetTitle || 'Target Page')}</small><span style="color:var(--secondary); font-size:0.75rem;">${escapeHtml(o.targetUrl)}</span></td>
          <td><span class="pill badge-low" style="font-size:0.78rem;">${escapeHtml(o.suggestedAnchor)}</span></td>
          <td style="text-align:center;"><strong>${o.currentInboundLinks}</strong></td>
          <td style="text-align:center;"><span class="badge badge-high">${o.relevanceScore}%</span></td>
          <td style="font-size:0.82rem; color:var(--secondary);">${escapeHtml(o.rationale)}</td>
        </tr>
      `).join('');
    }
  } catch (err) {
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--critical);">Failed to load link opportunities.</td></tr>';
  }
}

async function triggerAIAnalysis() {
  const auditId = currentAuditId || currentAuditData?.audit?.id;
  if (!auditId) {
    showToast('Please select or launch an audit first.', 'warning');
    return;
  }
  const btn = document.getElementById('reanalyzeAiBtn');
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...';
    btn.disabled = true;
  }
  try {
    showToast('Running AI Strategy & Intelligence analysis...', 'info');
    const res = await fetch(`/api/ai/analyze/${auditId}`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('AI Strategic Analysis finished successfully!', 'success');
      await loadAIInsights();
      navigate('ai-intelligence');
    } else {
      showToast(data.error || 'AI Analysis failed', 'error');
    }
  } catch (err) {
    showToast('AI Analysis error: ' + err.message, 'error');
  } finally {
    if (btn) {
      btn.innerHTML = orig || '<i class="fa-solid fa-wand-magic-sparkles" style="color:var(--primary);"></i> Run AI Analysis';
      btn.disabled = false;
    }
  }
}

async function updateInsightStatus(id, status) {
  try {
    await fetch(`/api/ai/insights/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    loadAIInsights();
    showToast(`Insight marked as ${status}.`, 'success');
  } catch { showToast('Failed to update insight status.', 'error'); }
}

// ─── 4. Page Explorer & Inspector ───────────────────────────────────────────

async function loadPages() {
  if (!currentAuditId) return;
  const tbody = document.getElementById('pagesTableTbody');
  if (tbody) tbody.innerHTML = renderSkeletonRows(6, 8);

  try {
    const res = await fetch(`/api/audits/${currentAuditId}/pages`);
    const data = await res.json();
    if (!data.success) return;

    allPagesCache = data.pages;
    renderPagesTable(data.pages);
  } catch (err) {
    console.error('Error loading pages:', err);
    if (tbody) tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--critical); padding:2rem;">Failed to load pages. Please try again.</td></tr>';
  }
}

function renderSkeletonRows(rows, cols) {
  return Array.from({ length: rows }, () =>
    `<tr>${Array.from({ length: cols }, () =>
      `<td><div class="skeleton-block" style="height:18px; border-radius:4px;"></div></td>`
    ).join('')}</tr>`
  ).join('');
}

function renderPagesTable(pages) {
  const tbody = document.getElementById('pagesTableTbody');
  if (!tbody) return;

  if (pages.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align:center; padding:3rem 2rem;">
          <div style="color:var(--secondary); display:flex; flex-direction:column; align-items:center; gap:0.75rem;">
            <i class="fa-solid fa-file-slash" style="font-size:2.5rem; color:var(--primary);"></i>
            <strong style="color:var(--text-dark);">No pages discovered yet</strong>
            <span style="font-size:0.88rem;">The crawl may still be in progress. Wait for it to complete.</span>
          </div>
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = pages.map(p => {
    const statusPill = p.http_status === 200
      ? '<span class="pill badge-low">200</span>'
      : `<span class="pill badge-critical">${p.http_status || 'ERR'}</span>`;
    const scoreColor = (p.page_score || 0) >= 80 ? 'var(--low)' : ((p.page_score || 0) >= 60 ? 'var(--high)' : 'var(--critical)');

    return `
      <tr>
        <td style="max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          <strong style="color:var(--text-dark);">${escapeHtml(p.url)}</strong>
        </td>
        <td>${statusPill}</td>
        <td style="max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          ${p.page_title ? escapeHtml(p.page_title) : '<span style="color:var(--critical);">Missing Title</span>'}
        </td>
        <td style="max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          ${p.h1 ? escapeHtml(p.h1) : '<span style="color:var(--high);">Missing H1</span>'}
        </td>
        <td><strong>${p.word_count || 0}</strong></td>
        <td><span class="pill ${p.issues_count > 0 ? 'badge-high' : 'badge-low'}">${p.issues_count || 0}</span></td>
        <td><strong style="color:${scoreColor}; font-size:1rem;">${p.page_score || 0}</strong></td>
        <td>
          <button class="btn btn-sm btn-outline-primary" onclick="openPageInspector(${p.id})">
            <i class="fa-solid fa-magnifying-glass"></i> Inspect
          </button>
        </td>
      </tr>`;
  }).join('');
}

function filterPagesTable() {
  const q = (document.getElementById('pageSearchInput')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('pageStatusFilter')?.value || '';
  const depthFilter = document.getElementById('pageDepthFilter')?.value || '';

  const filtered = (allPagesCache || []).filter(p => {
    const matchesQ = !q || p.url.toLowerCase().includes(q) || (p.page_title || '').toLowerCase().includes(q);

    let matchesStatus = true;
    if (statusFilter === '200') matchesStatus = (p.http_status === 200);
    else if (statusFilter === '3xx') matchesStatus = (p.http_status >= 300 && p.http_status < 400);
    else if (statusFilter === '4xx') matchesStatus = (p.http_status >= 400 && p.http_status < 500);
    else if (statusFilter === '5xx') matchesStatus = (p.http_status >= 500);
    else if (statusFilter === 'non-indexable') matchesStatus = (p.is_indexable == 0);

    let matchesDepth = true;
    if (depthFilter === '0') matchesDepth = (p.crawl_depth === 0);
    else if (depthFilter === '1') matchesDepth = (p.crawl_depth === 1);
    else if (depthFilter === '2') matchesDepth = (p.crawl_depth === 2);
    else if (depthFilter === '3') matchesDepth = ((p.crawl_depth || 0) >= 3);

    return matchesQ && matchesStatus && matchesDepth;
  });

  renderPagesTable(filtered);
}

async function openPageInspector(pageId) {
  try {
    const res = await fetch(`/api/pages/${pageId}`);
    const data = await res.json();
    if (!data.success) return;

    const p = data.page;
    window.inspectedPageData = data;

    document.getElementById('inspPageTypeBadge').textContent = (p.page_type || 'PAGE').toUpperCase();
    document.getElementById('inspHttpStatusBadge').textContent = `HTTP ${p.http_status}`;
    document.getElementById('inspPageUrl').textContent = p.url;

    switchInspectorTab('metadata');
    document.getElementById('pageInspectorModal').classList.add('show');
  } catch (err) {
    console.error('Error opening inspector:', err);
    showToast('Failed to load page details.', 'error');
  }
}

function closePageInspector() {
  document.getElementById('pageInspectorModal').classList.remove('show');
}

function switchInspectorTab(tab, btn) {
  if (btn) {
    document.querySelectorAll('#pageInspectorModal .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }

  const container = document.getElementById('inspectorTabContent');
  const d = window.inspectedPageData;
  if (!d) return;

  const p = d.page || {};
  const ai = d.aiAnalysis || null;
  const images = d.images || [];
  const links = d.links || [];
  const schemas = d.schemas || [];

  if (tab === 'metadata') {
    container.innerHTML = `
      <div class="grid-2">
        <div>
          <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">TITLE TAG (${p.title_length || 0} chars)</h4>
          <p style="background:var(--bg); padding:0.85rem; border-radius:6px; border:1px solid var(--border); font-size:0.9rem; color:var(--text-dark);">
            ${p.page_title ? escapeHtml(p.page_title) : '<span style="color:var(--critical);">No title tag found</span>'}
          </p>
        </div>
        <div>
          <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">META DESCRIPTION (${p.meta_description_length || 0} chars)</h4>
          <p style="background:var(--bg); padding:0.85rem; border-radius:6px; border:1px solid var(--border); font-size:0.9rem; color:var(--text-dark);">
            ${p.meta_description ? escapeHtml(p.meta_description) : '<span style="color:var(--high);">No meta description found</span>'}
          </p>
        </div>
      </div>
      <div style="margin-top:1rem;">
        <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">H1 HEADLINE</h4>
        <p style="background:var(--bg); padding:0.85rem; border-radius:6px; border:1px solid var(--border); font-size:0.9rem; color:var(--text-dark);">
          ${p.h1 ? escapeHtml(p.h1) : '<span style="color:var(--high);">No H1 tag detected</span>'}
        </p>
      </div>
      <div style="margin-top:1rem;">
        <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">CANONICAL URL</h4>
        <p style="background:var(--bg); padding:0.85rem; border-radius:6px; border:1px solid var(--border); font-size:0.85rem; font-family:monospace; color:var(--text-dark);">
          ${p.canonical ? escapeHtml(p.canonical) : '<span style="color:var(--high);">No canonical tag</span>'}
        </p>
      </div>`;
  } else if (tab === 'ai-generator') {
    container.innerHTML = `
      <div style="display:flex; gap:0.75rem; margin-bottom:1rem;">
        <button class="btn btn-sm btn-primary" onclick="generateAiTitles(${p.id})"><i class="fa-solid fa-wand-magic-sparkles"></i> Generate AI Titles</button>
        <button class="btn btn-sm btn-secondary" onclick="generateAiMeta(${p.id})"><i class="fa-solid fa-pen-nib"></i> Generate AI Meta Description</button>
      </div>
      <div id="aiGeneratorOutput">
        ${ai ? `
          <div class="ai-box">
            <h4 style="color:var(--text-dark); margin-bottom:0.5rem;">AI Search Intent & Content Assessment</h4>
            <p style="font-size:0.85rem; color:var(--text); margin-bottom:0.75rem;"><strong>Intent:</strong> ${escapeHtml(ai.search_intent || '')} | <strong>Primary Keyword:</strong> ${escapeHtml(ai.primary_keyword || '')}</p>
            <div style="font-size:0.85rem; line-height:1.6;">
              <strong style="color:var(--primary-dark);">Suggested Title:</strong><br>
              <code>${escapeHtml(ai.suggested_title || '')}</code><br><br>
              <strong style="color:var(--primary-dark);">Suggested Meta Description:</strong><br>
              <code>${escapeHtml(ai.suggested_meta || '')}</code>
            </div>
          </div>` : '<p style="color:var(--secondary); padding:1rem;">Click above to generate optimized Title and Meta Description options.</p>'}
      </div>`;
  } else if (tab === 'images-links') {
    container.innerHTML = `
      <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">PAGE IMAGES (${images.length})</h4>
      <div style="max-height:200px; overflow-y:auto; background:var(--bg); padding:0.75rem; border-radius:6px; border:1px solid var(--border); margin-bottom:1rem;">
        ${images.length > 0 ? images.map(img => `
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; padding:0.4rem 0; border-bottom:1px solid var(--border);">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:400px; color:var(--text-dark);">${escapeHtml(img.src || '')}</span>
            <span class="pill ${img.alt ? 'badge-low' : 'badge-critical'}">${img.alt ? 'Alt: ' + escapeHtml(img.alt.substring(0, 40)) : 'MISSING ALT'}</span>
          </div>`).join('') : '<p style="color:var(--secondary); font-size:0.85rem;">No images detected on this page.</p>'}
      </div>
      <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">PAGE LINKS (${links.length})</h4>
      <div style="max-height:200px; overflow-y:auto; background:var(--bg); padding:0.75rem; border-radius:6px; border:1px solid var(--border);">
        ${links.length > 0 ? links.map(l => `
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; padding:0.4rem 0; border-bottom:1px solid var(--border);">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:400px; color:var(--text-dark);">${escapeHtml(l.target_url || '')}</span>
            <span class="pill badge-info">${escapeHtml(l.link_type || '')}</span>
          </div>`).join('') : '<p style="color:var(--secondary); font-size:0.85rem;">No links found.</p>'}
      </div>`;
  } else if (tab === 'schema') {
    container.innerHTML = `
      <h4 style="font-size:0.9rem; margin-bottom:0.5rem; color:var(--secondary);">DETECTED STRUCTURED DATA (JSON-LD)</h4>
      ${schemas.length > 0 ? schemas.map(s => `
        <pre><code>${escapeHtml(s.raw_json || JSON.stringify(s, null, 2))}</code></pre>`).join('') :
        '<p style="color:var(--secondary); font-size:0.85rem; padding:1rem;">No JSON-LD or Microdata schema markup detected on this page.</p>'}`;
  }
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast('Copied to clipboard!', 'success', 2000))
      .catch(() => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); showToast('Copied!', 'success', 2000); });
  } else {
    prompt('Copy text:', text);
  }
}

async function generateAiTitles(pageId) {
  const out = document.getElementById('aiGeneratorOutput');
  out.innerHTML = '<p style="color:var(--primary-dark); font-weight:600;"><i class="fa-solid fa-spinner fa-spin"></i> Generating high-CTR title variations...</p>';
  try {
    const res = await fetch('/api/ai/generate/title', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId })
    });
    const data = await res.json();
    if (data.success && data.options) {
      out.innerHTML = `
        <div class="card" style="background:var(--surface); border-left:4px solid var(--primary); box-shadow:var(--shadow);">
          <h4 style="font-size:1.05rem; margin-bottom:0.75rem; color:var(--text-dark);">AI Recommended Titles:</h4>
          ${data.options.map((opt, idx) => `
            <div style="margin-bottom:0.75rem; padding:0.75rem; background:var(--bg); border-radius:6px; border:1px solid var(--border);">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong style="color:var(--text-dark); font-size:0.92rem;">Option ${idx + 1}: ${escapeHtml(opt.title)}</strong>
                <button class="btn btn-sm btn-secondary" onclick="copyText(${JSON.stringify(opt.title).replace(/"/g, '&quot;')})">Copy</button>
              </div>
              <small style="color:var(--secondary); margin-top:0.25rem; display:block;">${escapeHtml(opt.rationale)}</small>
            </div>`).join('')}
        </div>`;
    } else {
      out.innerHTML = `<p style="color:var(--critical);">No titles generated. ${escapeHtml(data.error || 'Please configure an AI provider in Settings.')}</p>`;
    }
  } catch (err) {
    out.innerHTML = `<p style="color:var(--critical);">Error: ${escapeHtml(err.message)}</p>`;
  }
}

async function generateAiMeta(pageId) {
  const out = document.getElementById('aiGeneratorOutput');
  out.innerHTML = '<p style="color:var(--primary-dark); font-weight:600;"><i class="fa-solid fa-spinner fa-spin"></i> Generating meta description...</p>';
  try {
    const res = await fetch('/api/ai/generate/meta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId })
    });
    const data = await res.json();
    if (data.success && data.meta_description) {
      out.innerHTML = `
        <div class="card" style="background:var(--surface); border-left:4px solid var(--primary); box-shadow:var(--shadow);">
          <h4 style="font-size:1.05rem; margin-bottom:0.75rem; color:var(--text-dark);">Generated Meta Description:</h4>
          <div style="padding:0.85rem; background:var(--bg); border-radius:6px; border:1px solid var(--border); font-size:0.9rem; line-height:1.5; color:var(--text-dark);">
            ${escapeHtml(data.meta_description)}
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.75rem;">
            <small style="color:var(--secondary); font-weight:600;">${data.char_count || data.meta_description.length} characters | ${escapeHtml(data.rationale || '')}</small>
            <button class="btn btn-sm btn-primary" onclick="copyText(${JSON.stringify(data.meta_description).replace(/"/g, '&quot;')})">Copy</button>
          </div>
        </div>`;
    } else {
      out.innerHTML = `<p style="color:var(--critical);">${escapeHtml(data.error || 'Please configure an AI provider in Settings.')}</p>`;
    }
  } catch (err) {
    out.innerHTML = `<p style="color:var(--critical);">Error: ${escapeHtml(err.message)}</p>`;
  }
}

// ─── 5. Issues Engine ───────────────────────────────────────────────────────

async function loadIssues() {
  if (!currentAuditId) return;
  const container = document.getElementById('issuesListContainer');
  if (container) {
    container.innerHTML = `
      <div class="skeleton-block" style="height:90px;"></div>
      <div class="skeleton-block" style="height:90px;"></div>
      <div class="skeleton-block" style="height:90px;"></div>`;
  }

  const category = document.getElementById('issueCategoryFilter')?.value || '';
  const severity = document.getElementById('issueSeverityFilter')?.value || '';
  const status = document.getElementById('issueStatusFilter')?.value || '';

  try {
    let url = `/api/audits/${currentAuditId}/issues?`;
    if (category) url += `category=${category}&`;
    if (severity) url += `severity=${severity}&`;
    if (status) url += `status=${status}&`;

    const res = await fetch(url);
    const data = await res.json();
    if (!data.success) return;

    allIssuesCache = data.issues;
    renderIssuesList(data.issues);
  } catch (err) {
    console.error('Error loading issues:', err);
    if (container) container.innerHTML = '<p style="color:var(--critical); text-align:center; padding:2rem;">Failed to load issues. Please try again.</p>';
  }
}
window.loadIssues = loadIssues;

function renderIssuesList(issues) {
  const container = document.getElementById('issuesListContainer');
  if (!container) return;

  if (!issues || issues.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:3rem 2rem;">
        <i class="fa-solid fa-circle-check" style="font-size:3rem; color:var(--low); margin-bottom:1rem; display:block;"></i>
        <strong style="color:var(--text-dark); font-size:1.05rem; display:block; margin-bottom:0.5rem;">No Issues Found</strong>
        <span style="color:var(--secondary); font-size:0.88rem;">No SEO issues match the current filters. Try clearing the filters or run a new audit.</span>
      </div>`;
    return;
  }

  container.innerHTML = issues.map(i => {
    const isResolved = i.status === 'resolved';
    const isIgnored = i.status === 'ignored';
    const statusBadge = isResolved
      ? '<span class="pill badge-low"><i class="fa-solid fa-circle-check"></i> RESOLVED</span>'
      : (isIgnored
        ? '<span class="pill" style="background:var(--border); color:var(--secondary);"><i class="fa-solid fa-eye-slash"></i> IGNORED</span>'
        : '<span class="pill badge-high"><i class="fa-solid fa-circle-dot"></i> OPEN</span>');

    return `
    <div class="card" style="margin-bottom:0; background:var(--surface); opacity:${isResolved || isIgnored ? '0.8' : '1'}; border-left:4px solid ${isResolved ? 'var(--low)' : (i.severity === 'critical' ? 'var(--critical)' : (i.severity === 'high' ? 'var(--high)' : 'var(--medium)'))};">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.5rem;">
        <div>
          ${statusBadge}
          <span class="pill badge-${i.severity || 'info'}" style="margin-right:0.5rem; margin-left:0.35rem;">${(i.severity || 'MEDIUM').toUpperCase()}</span>
          <span class="pill badge-info">${(i.category || 'TECHNICAL').toUpperCase()}</span>
          <h4 style="font-size:1.1rem; font-weight:700; margin-top:0.5rem; color:var(--text-dark); ${isResolved ? 'text-decoration: line-through; opacity:0.8;' : ''}">${escapeHtml(i.title)}</h4>
        </div>
        <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
          ${i.page_url ? `<small style="color:var(--secondary); font-family:monospace; word-break:break-all; background:var(--bg); padding:0.2rem 0.5rem; border-radius:4px; border:1px solid var(--border);">${escapeHtml(i.page_url)}</small>` : ''}
          <div style="display:flex; gap:0.35rem;">
            ${!isResolved 
              ? `<button class="btn btn-sm" style="color:var(--low); border:1px solid rgba(16,185,129,0.3); background:rgba(16,185,129,0.06);" onclick="updateIssueStatus('${i.id}', 'resolved', event)" title="Mark as resolved"><i class="fa-solid fa-check"></i> Resolve</button>`
              : `<button class="btn btn-sm btn-secondary" onclick="updateIssueStatus('${i.id}', 'open', event)" title="Re-open issue"><i class="fa-solid fa-rotate-left"></i> Reopen</button>`}
            ${!isIgnored
              ? `<button class="btn btn-sm btn-secondary" style="color:var(--secondary); font-size:0.75rem;" onclick="updateIssueStatus('${i.id}', 'ignored', event)" title="Ignore this issue"><i class="fa-solid fa-eye-slash"></i></button>`
              : `<button class="btn btn-sm btn-secondary" style="font-size:0.75rem;" onclick="updateIssueStatus('${i.id}', 'open', event)" title="Unignore"><i class="fa-solid fa-eye"></i></button>`}
          </div>
        </div>
      </div>
      <p style="color:var(--text); font-size:0.9rem; margin-bottom:0.5rem;"><strong>Problem:</strong> ${escapeHtml(i.description)}</p>
      <p style="color:var(--secondary); font-size:0.85rem; margin-bottom:0.5rem;"><strong>Impact:</strong> ${escapeHtml(i.impact || 'Affects organic visibility')}</p>
      <div style="background:var(--bg); padding:0.85rem; border-radius:6px; border:1px solid var(--border); font-size:0.88rem; margin-top:0.5rem;">
        <strong style="color:var(--primary-dark);">Recommended Action:</strong> ${escapeHtml(i.recommendation)}
      </div>
    </div>`;
  }).join('');
}
window.renderIssuesList = renderIssuesList;

// ─── Detailed Benchmark Audit View (Phase B) ─────────────────────────────
let allDetailedChecksCache = [];

async function loadDetailedAuditView(auditId, forceRerun = false) {
  if (!auditId) {
    auditId = currentAuditId;
  }
  if (!auditId) {
    if (typeof showToast === 'function') showToast('Please select or run an audit first.', 'info');
    return;
  }

  const container = document.getElementById('detailedChecksListContainer');
  if (container) {
    container.innerHTML = `
      <div style="text-align:center; padding:3rem 1rem;">
        <i class="fa-solid fa-circle-notch fa-spin" style="font-size:2rem; color:var(--primary); margin-bottom:1rem; display:block;"></i>
        <div style="font-weight:700; color:var(--text-dark);">Evaluating 100+ Benchmark SEO Checks...</div>
        <div style="font-size:0.85rem; color:var(--text-muted); margin-top:0.25rem;">Checking technical, on-page, content, schema, links, security, and AI search signals.</div>
      </div>`;
  }

  try {
    let endpoint = `/api/audits/${auditId}/checks`;
    let method = 'GET';
    let headers = typeof getAuthHeaders === 'function' ? getAuthHeaders() : {};

    if (forceRerun) {
      endpoint = `/api/audits/${auditId}/checks/run`;
      method = 'POST';
      const runRes = await fetch(endpoint, { method, headers });
      const runData = await runRes.json();
      if (!runData.success) {
        if (typeof showToast === 'function') showToast(runData.error || 'Failed to re-run detailed checks', 'critical');
        return;
      }
      if (typeof showToast === 'function') showToast('Benchmark checks re-evaluated successfully!', 'success');
      endpoint = `/api/audits/${auditId}/checks`;
      method = 'GET';
    }

    const res = await fetch(endpoint);
    const data = await res.json();
    if (!data.success) {
      if (container) container.innerHTML = `<p style="color:var(--critical); text-align:center; padding:2rem;">Failed to load benchmark checks: ${escapeHtml(data.error || 'Unknown error')}</p>`;
      return;
    }

    allDetailedChecksCache = data.checks || [];

    // Populate Top-Level KPI counters
    const sum = data.summary || {};
    const kpiTotal = document.getElementById('benchKpiTotal');
    const kpiPassed = document.getElementById('benchKpiPassed');
    const kpiWarnings = document.getElementById('benchKpiWarnings');
    const kpiFailed = document.getElementById('benchKpiFailed');
    const kpiCritical = document.getElementById('benchKpiCritical');

    if (kpiTotal) kpiTotal.textContent = sum.total || allDetailedChecksCache.length;
    if (kpiPassed) kpiPassed.textContent = sum.passed != null ? sum.passed : 0;
    if (kpiWarnings) kpiWarnings.textContent = sum.warnings != null ? sum.warnings : 0;
    if (kpiFailed) kpiFailed.textContent = sum.failed != null ? sum.failed : 0;
    if (kpiCritical) kpiCritical.textContent = sum.critical != null ? sum.critical : 0;

    filterDetailedChecks();
  } catch (err) {
    console.error('Error loading detailed checks:', err);
    if (container) container.innerHTML = `<p style="color:var(--critical); text-align:center; padding:2rem;">Error: ${escapeHtml(err.message)}</p>`;
  }
}
window.loadDetailedAuditView = loadDetailedAuditView;

function filterDetailedChecks() {
  const search = (document.getElementById('detailedCheckSearch')?.value || '').toLowerCase().trim();
  const statusFilter = document.getElementById('detailedCheckStatusFilter')?.value || '';
  const categoryFilter = document.getElementById('detailedCheckCategoryFilter')?.value || '';
  const severityFilter = document.getElementById('detailedCheckSeverityFilter')?.value || '';

  let filtered = allDetailedChecksCache;

  if (statusFilter) {
    filtered = filtered.filter(c => c.status === statusFilter);
  }
  if (categoryFilter) {
    filtered = filtered.filter(c => c.category === categoryFilter);
  }
  if (severityFilter) {
    filtered = filtered.filter(c => c.severity === severityFilter);
  }
  if (search) {
    filtered = filtered.filter(c => {
      return (c.name || '').toLowerCase().includes(search) ||
        (c.check_code || '').toLowerCase().includes(search) ||
        (c.description || '').toLowerCase().includes(search) ||
        (c.actual_value || '').toLowerCase().includes(search) ||
        (c.why_it_matters || '').toLowerCase().includes(search);
    });
  }

  const visibleEl = document.getElementById('detailedChecksCountVisible');
  const totalEl = document.getElementById('detailedChecksCountTotal');
  if (visibleEl) visibleEl.textContent = filtered.length;
  if (totalEl) totalEl.textContent = allDetailedChecksCache.length;

  renderDetailedChecks(filtered);
}
window.filterDetailedChecks = filterDetailedChecks;

function renderDetailedChecks(checks) {
  const container = document.getElementById('detailedChecksListContainer');
  if (!container) return;

  if (!checks || checks.length === 0) {
    container.innerHTML = `
      <div class="card" style="text-align:center; padding:3rem 2rem;">
        <i class="fa-solid fa-list-check" style="font-size:3rem; color:var(--text-muted); margin-bottom:1rem; display:block;"></i>
        <strong style="color:var(--text-dark); font-size:1.05rem; display:block; margin-bottom:0.5rem;">No Benchmark Checks Found</strong>
        <span style="color:var(--secondary); font-size:0.88rem;">No checks match the selected criteria. Try adjusting the search or filters.</span>
      </div>`;
    return;
  }

  container.innerHTML = checks.map(c => {
    let statusBadge = '';
    if (c.status === 'PASS') {
      statusBadge = '<span class="pill badge-pass"><i class="fa-solid fa-check"></i> PASS</span>';
    } else if (c.status === 'WARNING') {
      statusBadge = '<span class="pill badge-warning"><i class="fa-solid fa-triangle-exclamation"></i> WARNING</span>';
    } else if (c.status === 'FAIL') {
      statusBadge = '<span class="pill badge-fail"><i class="fa-solid fa-xmark"></i> FAIL</span>';
    } else {
      statusBadge = `<span class="pill badge-na"><i class="fa-solid fa-circle-question"></i> ${c.status}</span>`;
    }

    let sevBadge = `<span class="pill badge-${(c.severity || 'low').toLowerCase()}">${c.severity || 'INFO'}</span>`;
    let sampleUrls = [];
    try {
      sampleUrls = typeof c.sample_urls === 'string' ? JSON.parse(c.sample_urls) : (c.sample_urls || []);
    } catch {}

    const hasAffected = c.affected_count > 0 || sampleUrls.length > 0;

    return `
      <div class="check-card status-${c.status}">
        <div class="check-card-header">
          <div class="check-title-row">
            ${statusBadge}
            ${sevBadge}
            <span class="check-code-tag">${escapeHtml(c.check_code)}</span>
            <span style="font-size:0.75rem; font-weight:700; color:var(--primary); text-transform:uppercase; letter-spacing:0.04em;">
              ${escapeHtml(c.category)} &rsaquo; ${escapeHtml(c.subcategory || c.category)}
            </span>
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem;">
            ${c.automatable ? '<span class="pill" style="background:rgba(91,155,213,0.1); color:var(--primary); font-size:0.7rem;"><i class="fa-solid fa-bolt"></i> Automatable</span>' : ''}
            <span style="font-weight:700; font-size:0.85rem; color:${c.score >= 80 ? 'var(--low)' : (c.score >= 50 ? 'var(--medium)' : 'var(--critical)')};">
              Score: ${c.score}/100
            </span>
          </div>
        </div>

        <h3 class="check-title">${escapeHtml(c.name)}</h3>
        <p style="font-size:0.88rem; color:var(--text); margin:0.35rem 0 0.65rem 0; line-height:1.45;">
          ${escapeHtml(c.description)}
        </p>

        <!-- Actual vs Expected Values Comparison Grid (Mandatory Benchmark Standard) -->
        <div class="check-values-grid">
          <div class="check-val-item">
            <label><i class="fa-solid fa-magnifying-glass"></i> Actual Measured Value</label>
            <div class="val-actual" style="color:${c.status === 'FAIL' ? 'var(--critical)' : (c.status === 'WARNING' ? 'var(--medium)' : 'var(--low)')};">
              ${escapeHtml(c.actual_value || 'N/A')}
            </div>
          </div>
          <div class="check-val-item">
            <label><i class="fa-solid fa-bullseye"></i> Expected Recommended Value</label>
            <div class="val-expected">
              ${escapeHtml(c.expected_value || 'Industry standard')}
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-top:0.4rem;">
          <div style="font-size:0.82rem; color:var(--text-muted);">
            ${hasAffected ? `<i class="fa-solid fa-file-lines"></i> Affected: <strong>${c.affected_count || sampleUrls.length} pages</strong>` : '<i class="fa-solid fa-circle-check" style="color:var(--low);"></i> 0 pages negatively affected'}
            ${sampleUrls.length > 0 ? `<button class="btn btn-sm btn-secondary" onclick="openAffectedPagesModal('${escapeHtml(c.check_code)}')" style="margin-left:0.5rem; padding:0.15rem 0.5rem; font-size:0.75rem;">View Affected URLs</button>` : ''}
          </div>

          <button type="button" class="check-details-toggle" onclick="toggleCheckDetails('${escapeHtml(c.check_code)}')">
            <span>Evidence & Remediation</span>
            <i class="fa-solid fa-chevron-down" id="toggleIcon-${escapeHtml(c.check_code)}"></i>
          </button>
        </div>

        <!-- Expandable Evidence & How-To-Fix Panel -->
        <div id="checkDetailsPanel-${escapeHtml(c.check_code)}" class="check-details-panel">
          ${c.why_it_matters ? `
            <div class="check-detail-section">
              <h4><i class="fa-solid fa-circle-info" style="color:var(--primary);"></i> Why It Matters</h4>
              <p>${escapeHtml(c.why_it_matters)}</p>
            </div>` : ''}

          ${c.evidence ? `
            <div class="check-detail-section">
              <h4><i class="fa-solid fa-code"></i> Technical Evidence / Extraction</h4>
              <div class="check-evidence-box">${escapeHtml(c.evidence)}</div>
            </div>` : ''}

          ${c.how_to_fix ? `
            <div class="check-detail-section">
              <h4><i class="fa-solid fa-wrench" style="color:var(--high);"></i> How To Fix (Developer Instructions)</h4>
              <p style="background:var(--surface-alt); padding:0.6rem 0.8rem; border-radius:6px; border-left:3px solid var(--primary);">${escapeHtml(c.how_to_fix)}</p>
            </div>` : ''}

          ${c.ai_recommendation ? `
            <div class="check-detail-section">
              <h4><i class="fa-solid fa-wand-magic-sparkles" style="color:#7C83FD;"></i> AI Strategic Recommendation</h4>
              <p style="color:#4338CA; font-weight:500;">${escapeHtml(c.ai_recommendation)}</p>
            </div>` : ''}
        </div>
      </div>
    `;
  }).join('');
}
window.renderDetailedChecks = renderDetailedChecks;

function toggleCheckDetails(checkCode) {
  const panel = document.getElementById(`checkDetailsPanel-${checkCode}`);
  const icon = document.getElementById(`toggleIcon-${checkCode}`);
  if (!panel) return;
  if (panel.classList.contains('open')) {
    panel.classList.remove('open');
    if (icon) icon.className = 'fa-solid fa-chevron-down';
  } else {
    panel.classList.add('open');
    if (icon) icon.className = 'fa-solid fa-chevron-up';
  }
}
window.toggleCheckDetails = toggleCheckDetails;

function openAffectedPagesModal(checkCode) {
  const check = allDetailedChecksCache.find(c => c.check_code === checkCode);
  if (!check) return;

  const modal = document.getElementById('affectedPagesModal');
  const title = document.getElementById('affectedModalTitle');
  const desc = document.getElementById('affectedModalDescription');
  const list = document.getElementById('affectedPagesList');

  if (title) title.innerHTML = `<i class="fa-solid fa-list-check"></i> Affected Pages: ${escapeHtml(check.name)}`;
  if (desc) desc.textContent = `${check.affected_count || 0} pages affected. Status: ${check.status}. Actual: ${check.actual_value}`;

  let urls = [];
  try {
    urls = typeof check.sample_urls === 'string' ? JSON.parse(check.sample_urls) : (check.sample_urls || []);
  } catch {}

  if (list) {
    if (urls.length === 0) {
      list.innerHTML = '<p style="color:var(--text-muted); padding:1rem; text-align:center;">No specific sample URLs recorded for this check.</p>';
    } else {
      list.innerHTML = urls.map(u => `
        <div style="display:flex; justify-content:space-between; align-items:center; background:var(--surface-alt); padding:0.6rem 0.85rem; border-radius:6px; border:1px solid var(--border);">
          <a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer" style="font-size:0.85rem; color:var(--primary); text-decoration:none; word-break:break-all; font-weight:500;">
            ${escapeHtml(u)} <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:0.75rem; margin-left:0.3rem;"></i>
          </a>
        </div>
      `).join('');
    }
  }

  if (modal) modal.style.display = 'flex';
}
window.openAffectedPagesModal = openAffectedPagesModal;

function closeAffectedPagesModal() {
  const modal = document.getElementById('affectedPagesModal');
  if (modal) modal.style.display = 'none';
}
window.closeAffectedPagesModal = closeAffectedPagesModal;

// ─── 6. Site Health Category Tabs ───────────────────────────────────────────

function switchHealthTab(category, btn) {
  if (btn) {
    document.querySelectorAll('#view-site-health .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }

  const container = document.getElementById('healthTabContent');
  if (!currentAuditData) {
    container.innerHTML = '<p style="color:var(--secondary); padding:1.5rem;">Select an audit to view health data.</p>';
    return;
  }

  const audit = currentAuditData.audit;
  const sitemap = currentAuditData.sitemap;
  const robots = currentAuditData.robots;
  const issuesCount = currentAuditData.issuesCount || {};

  if (category === 'technical') {
    const isHttps = (audit.url || '').startsWith('https://');
    container.innerHTML = `
      <div class="grid-3">
        <div class="stat-card">
          <div class="stat-title">Technical Score <i class="fa-solid fa-server"></i></div>
          <div class="stat-value" style="color:${audit.technical_score >= 80 ? 'var(--low)' : audit.technical_score >= 60 ? 'var(--high)' : 'var(--critical)'};">${audit.technical_score || 0}/100</div>
          <div class="stat-sub">${audit.technical_score >= 80 ? 'Strong technical foundation' : 'Needs improvement'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">HTTPS Security <i class="fa-solid fa-lock"></i></div>
          <div class="stat-value" style="font-size:1.3rem; color:${isHttps ? 'var(--low)' : 'var(--critical)'};">${isHttps ? '✅ Enabled' : '❌ Not Secured'}</div>
          <div class="stat-sub">${isHttps ? 'SSL/TLS active' : 'Migrate to HTTPS immediately'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Pages Discovered <i class="fa-solid fa-file-lines"></i></div>
          <div class="stat-value">${audit.pages_discovered || 0}</div>
          <div class="stat-sub">${audit.pages_analyzed || 0} successfully analyzed</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Critical Blockers <i class="fa-solid fa-triangle-exclamation" style="color:var(--critical);"></i></div>
          <div class="stat-value" style="color:var(--critical);">${issuesCount.critical || 0}</div>
          <div class="stat-sub">Requires immediate fix</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">High Priority Issues <i class="fa-solid fa-circle-exclamation" style="color:var(--high);"></i></div>
          <div class="stat-value" style="color:var(--high);">${issuesCount.high || 0}</div>
          <div class="stat-sub">Top ranking risks</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Max Crawl Depth <i class="fa-solid fa-layer-group"></i></div>
          <div class="stat-value" style="font-size:1.4rem;">${audit.max_depth || 3} levels</div>
          <div class="stat-sub">Configured crawl depth</div>
        </div>
      </div>`;

  } else if (category === 'onpage') {
    container.innerHTML = `
      <div class="grid-3" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">On-Page Score <i class="fa-solid fa-tags"></i></div>
          <div class="stat-value" style="color:${audit.onpage_score >= 80 ? 'var(--low)' : audit.onpage_score >= 60 ? 'var(--high)' : 'var(--critical)'};">${audit.onpage_score || 0}/100</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Total Pages Analyzed</div>
          <div class="stat-value">${audit.pages_analyzed || 0}</div>
          <div class="stat-sub">HTML pages with metadata</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">On-Page Issues Found</div>
          <div class="stat-value" style="color:var(--high);">${issuesCount.medium || 0}</div>
          <div class="stat-sub">Medium priority on-page</div>
        </div>
      </div>
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:var(--radius-sm); padding:1.25rem;">
        <h4 style="margin-bottom:0.75rem; font-size:0.95rem; color:var(--text-dark);">On-Page Checklist</h4>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:0.6rem; font-size:0.88rem;">
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.onpage_score >= 70 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.onpage_score >= 70 ? 'var(--low)' : 'var(--critical)'}; margin-right:0.5rem;"></i>
            Title tags present and within 50–60 character limit
          </li>
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.onpage_score >= 65 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.onpage_score >= 65 ? 'var(--low)' : 'var(--high)'}; margin-right:0.5rem;"></i>
            Meta descriptions present and within 150–160 characters
          </li>
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.onpage_score >= 60 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.onpage_score >= 60 ? 'var(--low)' : 'var(--high)'}; margin-right:0.5rem;"></i>
            H1 tags present on all important pages
          </li>
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.onpage_score >= 75 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.onpage_score >= 75 ? 'var(--low)' : 'var(--medium)'}; margin-right:0.5rem;"></i>
            Canonical tags configured on all pages
          </li>
        </ul>
        <p style="margin-top:1rem; font-size:0.82rem; color:var(--secondary);">
          <i class="fa-solid fa-lightbulb" style="color:var(--primary-dark);"></i> 
          Navigate to <strong>Page Explorer</strong> and click <strong>Inspect</strong> on any page to see specific metadata issues and AI-generated fixes.
        </p>
      </div>`;

  } else if (category === 'content') {
    container.innerHTML = `
      <div class="grid-3" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">Content Score <i class="fa-solid fa-align-left"></i></div>
          <div class="stat-value" style="color:${audit.content_score >= 80 ? 'var(--low)' : audit.content_score >= 60 ? 'var(--high)' : 'var(--critical)'};">${audit.content_score || 0}/100</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Pages Analyzed</div>
          <div class="stat-value">${audit.pages_analyzed || 0}</div>
          <div class="stat-sub">Content depth assessed</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Content Issues</div>
          <div class="stat-value" style="color:var(--medium);">${issuesCount.low || 0}</div>
          <div class="stat-sub">Low priority improvements</div>
        </div>
      </div>
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:var(--radius-sm); padding:1.25rem;">
        <h4 style="margin-bottom:0.75rem; font-size:0.95rem; color:var(--text-dark);">Content Quality Indicators</h4>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:0.6rem; font-size:0.88rem;">
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.content_score >= 70 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.content_score >= 70 ? 'var(--low)' : 'var(--critical)'}; margin-right:0.5rem;"></i>
            Average word count ≥ 400 words per page
          </li>
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.content_score >= 60 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.content_score >= 60 ? 'var(--low)' : 'var(--high)'}; margin-right:0.5rem;"></i>
            Proper heading hierarchy (H1 → H2 → H3)
          </li>
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.content_score >= 65 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.content_score >= 65 ? 'var(--low)' : 'var(--high)'}; margin-right:0.5rem;"></i>
            No thin content pages (< 200 words)
          </li>
          <li style="color:var(--text);">
            <i class="fa-solid ${audit.content_score >= 80 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.content_score >= 80 ? 'var(--low)' : 'var(--medium)'}; margin-right:0.5rem;"></i>
            No duplicate content detected
          </li>
        </ul>
        <p style="margin-top:1rem; font-size:0.82rem; color:var(--secondary);">
          <i class="fa-solid fa-lightbulb" style="color:var(--primary-dark);"></i>
          Use the <strong>Issues Engine</strong> with filter <strong>Category: Content</strong> to see all content-specific recommendations.
        </p>
      </div>`;

  } else if (category === 'indexability') {
    container.innerHTML = `
      <div class="grid-3" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">Indexability Score <i class="fa-solid fa-magnifying-glass"></i></div>
          <div class="stat-value" style="color:${audit.indexability_score >= 80 ? 'var(--low)' : audit.indexability_score >= 60 ? 'var(--high)' : 'var(--critical)'};">${audit.indexability_score || 0}/100</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">robots.txt Status</div>
          <div class="stat-value" style="font-size:1.2rem; color:${robots?.exists ? 'var(--low)' : 'var(--critical)'};">${robots?.exists ? '✅ Found' : '❌ Missing'}</div>
          <div class="stat-sub">${robots?.exists ? 'Crawl directives present' : 'Add a robots.txt file'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">XML Sitemap Status</div>
          <div class="stat-value" style="font-size:1.2rem; color:${sitemap?.exists ? 'var(--low)' : 'var(--critical)'};">${sitemap?.exists ? '✅ Found' : '❌ Missing'}</div>
          <div class="stat-sub">${sitemap?.exists ? `${sitemap.total_urls || 0} URLs listed` : 'Submit a sitemap to Google Search Console'}</div>
        </div>
      </div>
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:var(--radius-sm); padding:1.25rem;">
        <h4 style="margin-bottom:0.75rem; font-size:0.95rem; color:var(--text-dark);">Indexability Checklist</h4>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:0.6rem; font-size:0.88rem;">
          <li><i class="fa-solid ${robots?.exists ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${robots?.exists ? 'var(--low)' : 'var(--critical)'}; margin-right:0.5rem;"></i> robots.txt accessible</li>
          <li><i class="fa-solid ${sitemap?.exists ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${sitemap?.exists ? 'var(--low)' : 'var(--high)'}; margin-right:0.5rem;"></i> XML sitemap present and valid</li>
          <li><i class="fa-solid ${(sitemap?.not_found_urls || 0) === 0 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${(sitemap?.not_found_urls || 0) === 0 ? 'var(--low)' : 'var(--critical)'}; margin-right:0.5rem;"></i> No 404 URLs in sitemap (${sitemap?.not_found_urls || 0} found)</li>
          <li><i class="fa-solid ${(sitemap?.redirect_urls || 0) === 0 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${(sitemap?.redirect_urls || 0) === 0 ? 'var(--low)' : 'var(--medium)'}; margin-right:0.5rem;"></i> No redirected URLs in sitemap (${sitemap?.redirect_urls || 0} found)</li>
        </ul>
      </div>`;

  } else if (category === 'schema') {
    container.innerHTML = `
      <div class="grid-3" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">Schema Score <i class="fa-solid fa-code"></i></div>
          <div class="stat-value" style="color:${audit.schema_score >= 80 ? 'var(--low)' : audit.schema_score >= 40 ? 'var(--high)' : 'var(--critical)'};">${audit.schema_score || 0}/100</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Pages Analyzed</div>
          <div class="stat-value">${audit.pages_analyzed || 0}</div>
          <div class="stat-sub">Scanned for JSON-LD</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Schema Issues</div>
          <div class="stat-value" style="color:var(--medium);">${issuesCount.low || 0}</div>
          <div class="stat-sub">Structure data gaps</div>
        </div>
      </div>
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:var(--radius-sm); padding:1.25rem;">
        <h4 style="margin-bottom:0.75rem; font-size:0.95rem; color:var(--text-dark);">Recommended Schema Types</h4>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:0.6rem; font-size:0.88rem; color:var(--text);">
          <li><i class="fa-solid fa-code" style="color:var(--primary-dark); margin-right:0.5rem;"></i> <strong>Organization</strong> — Brand name, logo, contact, social profiles</li>
          <li><i class="fa-solid fa-code" style="color:var(--primary-dark); margin-right:0.5rem;"></i> <strong>WebSite</strong> — Sitelinks searchbox, name, URL</li>
          <li><i class="fa-solid fa-code" style="color:var(--primary-dark); margin-right:0.5rem;"></i> <strong>BreadcrumbList</strong> — Navigation hierarchy for rich results</li>
          <li><i class="fa-solid fa-code" style="color:var(--primary-dark); margin-right:0.5rem;"></i> <strong>Article / BlogPosting</strong> — For blog content and news articles</li>
          <li><i class="fa-solid fa-code" style="color:var(--primary-dark); margin-right:0.5rem;"></i> <strong>FAQPage</strong> — FAQ sections for rich search results</li>
        </ul>
        <p style="margin-top:1rem; font-size:0.82rem; color:var(--secondary);">
          <i class="fa-solid fa-lightbulb" style="color:var(--primary-dark);"></i>
          Use <strong>Page Inspector → Schema tab</strong> on individual pages to view detected structured data.
        </p>
      </div>`;

  } else if (category === 'images') {
    container.innerHTML = `
      <div class="grid-3" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">Images Score <i class="fa-solid fa-image"></i></div>
          <div class="stat-value" style="color:${audit.images_score >= 80 ? 'var(--low)' : audit.images_score >= 60 ? 'var(--high)' : 'var(--critical)'};">${audit.images_score || 0}/100</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Pages Scanned</div>
          <div class="stat-value">${audit.pages_analyzed || 0}</div>
          <div class="stat-sub">Image alt-text checked</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Image Issues Found</div>
          <div class="stat-value" style="color:var(--high);">${issuesCount.high || 0}</div>
          <div class="stat-sub">Including missing alt text</div>
        </div>
      </div>
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:var(--radius-sm); padding:1.25rem;">
        <h4 style="margin-bottom:0.75rem; font-size:0.95rem; color:var(--text-dark);">Image SEO Best Practices</h4>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:0.6rem; font-size:0.88rem; color:var(--text);">
          <li><i class="fa-solid ${audit.images_score >= 80 ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${audit.images_score >= 80 ? 'var(--low)' : 'var(--critical)'}; margin-right:0.5rem;"></i> All important images have descriptive alt text</li>
          <li><i class="fa-solid fa-circle-info" style="color:var(--info); margin-right:0.5rem;"></i> Images use descriptive filenames (not IMG_1234.jpg)</li>
          <li><i class="fa-solid fa-circle-info" style="color:var(--info); margin-right:0.5rem;"></i> Images include width & height attributes to prevent layout shift</li>
          <li><i class="fa-solid fa-circle-info" style="color:var(--info); margin-right:0.5rem;"></i> Below-fold images use loading="lazy"</li>
          <li><i class="fa-solid fa-circle-info" style="color:var(--info); margin-right:0.5rem;"></i> Images served in WebP or AVIF format for performance</li>
        </ul>
        <p style="margin-top:1rem; font-size:0.82rem; color:var(--secondary);">
          <i class="fa-solid fa-lightbulb" style="color:var(--primary-dark);"></i>
          Open <strong>Page Inspector → Images & Links</strong> on any page to view per-image alt text status.
        </p>
      </div>`;

  } else if (category === 'robots-sitemap') {
    container.innerHTML = `
      <div class="grid-2">
        <div class="card" style="background:var(--surface);">
          <h4 style="font-size:1.05rem; margin-bottom:0.5rem; color:var(--text-dark);"><i class="fa-solid fa-robot" style="color:var(--primary-dark);"></i> robots.txt Evaluation</h4>
          <p style="font-size:0.85rem; color:var(--secondary); margin-bottom:0.75rem;">Status: ${robots?.exists ? '✅ Accessible' : '❌ Missing'}</p>
          ${robots?.exists ? `<pre><code>${escapeHtml(robots.raw_content || 'No content')}</code></pre>` : '<p style="color:var(--critical); font-size:0.88rem;">No robots.txt found. Create one at your domain root to guide search engine crawlers.</p>'}
        </div>
        <div class="card" style="background:var(--surface);">
          <h4 style="font-size:1.05rem; margin-bottom:0.5rem; color:var(--text-dark);"><i class="fa-solid fa-sitemap" style="color:var(--primary-dark);"></i> XML Sitemap Evaluation</h4>
          <p style="font-size:0.85rem; color:var(--secondary); margin-bottom:0.5rem;">Status: ${sitemap?.exists ? '✅ Discovered' : '❌ Missing'}</p>
          ${sitemap?.exists ? `
            <div style="display:flex; flex-direction:column; gap:0.5rem; font-size:0.88rem;">
              <div style="display:flex; justify-content:space-between; padding:0.5rem; background:var(--bg); border-radius:6px; border:1px solid var(--border);">
                <span>Total URLs</span><strong>${sitemap.total_urls || 0}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding:0.5rem; background:var(--low-bg); border-radius:6px; border:1px solid var(--low-border);">
                <span style="color:var(--low);">Valid (200) URLs</span><strong style="color:var(--low);">${sitemap.valid_urls || 0}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding:0.5rem; background:var(--critical-bg); border-radius:6px; border:1px solid var(--critical-border);">
                <span style="color:var(--critical);">Broken (404) URLs</span><strong style="color:var(--critical);">${sitemap.not_found_urls || 0}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding:0.5rem; background:var(--medium-bg); border-radius:6px; border:1px solid var(--medium-border);">
                <span style="color:var(--medium);">Redirected URLs</span><strong style="color:var(--medium);">${sitemap.redirect_urls || 0}</strong>
              </div>
            </div>` : '<p style="color:var(--critical); font-size:0.88rem;">No XML sitemap found. Create and submit one to Google Search Console to accelerate indexation.</p>'}
        </div>
      </div>`;
  } else if (category === 'pagespeed') {
    loadPageSpeedHealthTab(container, audit);
  } else if (category === 'externallinks') {
    loadExternalLinksHealthTab(container, audit);
  }
}

// ─── 7. AI Chat Assistant ───────────────────────────────────────────────────

async function handleChatSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();

  if (!currentAuditId) {
    showToast('Please select or run an audit first.', 'warning');
    return;
  }
  if (!msg) return;

  input.value = '';
  appendChatBubble('user', msg);

  // Show typing indicator
  const typingId = 'typing-' + Date.now();
  const container = document.getElementById('chatMessages');
  const typingDiv = document.createElement('div');
  typingDiv.id = typingId;
  typingDiv.className = 'chat-bubble assistant typing-indicator';
  typingDiv.innerHTML = '<span></span><span></span><span></span>';
  container.appendChild(typingDiv);
  container.scrollTop = container.scrollHeight;

  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auditId: currentAuditId, message: msg })
    });
    const data = await res.json();

    // Remove typing indicator
    document.getElementById(typingId)?.remove();

    if (data.success && data.response) {
      appendChatBubble('assistant', data.response.content);
    } else {
      appendChatBubble('assistant', `Sorry, I couldn't answer that. ${data.error ? escapeHtml(data.error) : 'Please configure an AI provider in Settings.'}`);
    }
  } catch (err) {
    document.getElementById(typingId)?.remove();
    appendChatBubble('assistant', 'Sorry, I encountered a connection error. Please check the server is running.');
  }
}

function sendChatPrompt(prompt) {
  if (!currentAuditId) {
    showToast('Please select or run an audit first.', 'warning');
    return;
  }
  document.getElementById('chatInput').value = prompt;
  document.getElementById('chatForm').dispatchEvent(new Event('submit'));
}

function appendChatBubble(role, text) {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `chat-bubble ${role}`;
  div.innerHTML = (typeof DOMPurify !== 'undefined' ? DOMPurify.sanitize(marked.parse(text)) : marked.parse(text));
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

async function loadChatHistory() {
  if (!currentAuditId) return;
  try {
    const res = await fetch(`/api/ai/chat/${currentAuditId}`);
    const data = await res.json();
    if (data.success && data.history.length > 0) {
      const container = document.getElementById('chatMessages');
      container.innerHTML = '';
      data.history.forEach(m => appendChatBubble(m.role, m.content));
    }
  } catch { }
}

// ─── 8. Reports & Exports ───────────────────────────────────────────────────

// ─── 8. Reports & Exports (SiteVerve Role-Based Protection) ─────────────────

function syncReportRoleUI() {
  const isAdmin = Boolean(currentUser && currentUser.role === 'admin');
  if (isAdmin) {
    document.body.classList.remove('user-role-normal');
    document.body.classList.add('user-role-admin');
  } else {
    document.body.classList.remove('user-role-admin');
    document.body.classList.add('user-role-normal');
  }

  // Sync overview bar button
  const overviewBtn = document.getElementById('overviewPdfBtn');
  const overviewBtnText = document.getElementById('overviewPdfBtnText');
  if (overviewBtn && overviewBtnText) {
    if (isAdmin) {
      overviewBtnText.textContent = 'PDF';
      overviewBtn.title = 'Download PDF Report (Administrator)';
    } else {
      overviewBtnText.textContent = 'Report';
      overviewBtn.title = 'View Protected Audit Report';
    }
  }

  // Sync reports view if elements are present
  try { updateReportsView(); } catch {}
}
window.syncReportRoleUI = syncReportRoleUI;

function handleOverviewPdfClick() {
  const auditId = currentAuditId || currentAuditData?.audit?.id;
  if (!auditId) {
    showSwalAlert({
      title: 'No Audit Selected',
      text: 'Please select or run an SEO audit before viewing report details.',
      icon: 'warning'
    });
    return;
  }
  if (currentUser && currentUser.role === 'admin') {
    generatePDF();
  } else {
    openProtectedPdfViewer(auditId);
  }
}
window.handleOverviewPdfClick = handleOverviewPdfClick;

function updateReportsView() {
  const domainEl = document.getElementById('reportsDomainName');
  const badgeEl = document.getElementById('reportsAuditBadge');
  const scoreEl = document.getElementById('reportsOverallScore');
  const pagesEl = document.getElementById('reportsPagesCount');
  const issuesEl = document.getElementById('reportsIssuesCount');
  const pdfActionContainer = document.getElementById('pdfActionContainer');

  const audit = currentAuditData?.audit;
  if (!audit) {
    if (domainEl) domainEl.textContent = 'No audit selected';
    if (badgeEl) badgeEl.style.display = 'none';
    if (scoreEl) scoreEl.textContent = '--';
    if (pagesEl) pagesEl.textContent = '--';
    if (issuesEl) issuesEl.textContent = '--';
    return;
  }

  if (domainEl) domainEl.textContent = audit.domain || audit.url || 'Audit Target';
  if (badgeEl) {
    badgeEl.style.display = 'inline-block';
    badgeEl.textContent = (audit.status === 'completed' || audit.status === 'partial' || audit.status === 'blocked') ? 'Ready' : (audit.status || 'Active');
  }
  if (scoreEl) scoreEl.textContent = (audit.overall_score != null ? audit.overall_score : '--') + '/100';
  if (pagesEl) pagesEl.textContent = audit.pages_analyzed || audit.pages_discovered || 0;
  if (issuesEl) issuesEl.textContent = audit.issues_found != null ? audit.issues_found : (currentAuditData?.issuesCount?.total || 0);

  // Synchronize PDF Action Controls based on Role
  if (pdfActionContainer) {
    const isAdmin = Boolean(currentUser && currentUser.role === 'admin');
    if (isAdmin) {
      pdfActionContainer.innerHTML = `
        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
          <button id="viewPdfBtn" class="btn btn-secondary" style="flex: 1; padding: 0.65rem;" onclick="openProtectedPdfViewer(currentAuditId)">
            <i class="fa-solid fa-eye"></i> View PDF
          </button>
          <button id="genPdfBtn" class="btn btn-primary" style="flex: 1; padding: 0.65rem;" onclick="generatePDF()">
            <i class="fa-solid fa-download"></i> Download PDF
          </button>
        </div>
      `;
    } else {
      pdfActionContainer.innerHTML = `
        <div>
          <button id="viewPdfBtn" class="btn btn-primary" style="width: 100%; padding: 0.65rem;" onclick="openProtectedPdfViewer(currentAuditId)">
            <i class="fa-solid fa-shield-halved"></i> View Protected Report
          </button>
          <div class="admin-only-notice" style="margin-top: 0.6rem; font-size: 0.78rem; color: var(--secondary); display: flex; align-items: center; gap: 0.4rem;">
            <i class="fa-solid fa-lock" style="color: var(--primary);"></i>
            <span>Report download is available to administrators only.</span>
          </div>
        </div>
      `;
    }
  }
}

async function openProtectedPdfViewer(auditId) {
  auditId = auditId || currentAuditId || currentAuditData?.audit?.id;
  if (!auditId) {
    showSwalAlert({
      title: 'No Audit Selected',
      text: 'Please select or run an SEO audit before viewing the report.',
      icon: 'warning'
    });
    return;
  }
  if (!authToken) {
    showSwalToast('Please sign in to view protected audit reports.', 'info');
    openAuthModal('login', () => openProtectedPdfViewer(auditId));
    return;
  }

  const modal = document.getElementById('protectedReportViewerModal');
  const titleEl = document.getElementById('protectedViewerTitle');
  const subtitleEl = document.getElementById('protectedViewerSubtitle');
  const roleBadge = document.getElementById('protectedViewerRoleBadge');
  const adminDlBtn = document.getElementById('viewerAdminDownloadBtn');
  const adminPrintBtn = document.getElementById('viewerAdminPrintBtn');
  const watermarkEl = document.getElementById('protectedReportWatermark');
  const frame = document.getElementById('protectedPdfFrame');

  const domain = currentAuditData?.audit?.domain || currentAuditData?.audit?.url || 'Target';
  if (titleEl) titleEl.textContent = `SiteVerve Protected Report — ${domain}`;
  if (subtitleEl) subtitleEl.textContent = `Generated: ${new Date().toLocaleDateString()} • In-App Protected Inspection`;

  const isAdmin = Boolean(currentUser && currentUser.role === 'admin');
  if (isAdmin) {
    if (roleBadge) {
      roleBadge.textContent = 'Administrator (Full Access)';
      roleBadge.className = 'pill badge-low';
    }
    if (adminDlBtn) adminDlBtn.style.display = 'inline-flex';
    if (adminPrintBtn) adminPrintBtn.style.display = 'inline-flex';
    if (watermarkEl) watermarkEl.style.display = 'none';
  } else {
    if (roleBadge) {
      roleBadge.textContent = 'Protected View (Read-Only)';
      roleBadge.className = 'pill badge-info';
    }
    if (adminDlBtn) adminDlBtn.style.display = 'none';
    if (adminPrintBtn) adminPrintBtn.style.display = 'none';
    if (watermarkEl) {
      watermarkEl.style.display = 'block';
      const safeUser = (currentUser?.username || currentUser?.email || 'User').split('@')[0];
      const today = new Date().toISOString().split('T')[0];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220"><text x="20" y="110" fill="rgba(248,250,252,0.18)" font-size="13" font-weight="700" font-family="sans-serif" transform="rotate(-25 170 110)">SiteVerve • ${safeUser} • ${today}</text></svg>`;
      watermarkEl.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    }
  }

  if (modal) modal.style.display = 'flex';
  showSwalToast('Loading protected report viewer...', 'info');

  try {
    const res = await fetch(`/api/reports/pdf/${auditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (data.success && data.report) {
      const viewStreamUrl = data.report.viewUrl || `/api/reports/view/${encodeURIComponent(data.report.filename)}`;
      if (frame) {
        frame.src = `${viewStreamUrl}?token=${encodeURIComponent(authToken)}#toolbar=0&navpanes=0&scrollbar=1`;
      }
    } else {
      showSwalAlert({
        title: 'Viewer Notice',
        text: data.error || 'Could not load PDF representation. Displaying interactive web report view instead.',
        icon: 'info'
      });
      navigate('audit-overview');
      closeProtectedPdfViewer();
    }
  } catch (err) {
    showSwalAlert({
      title: 'Viewer Error',
      text: 'Failed to stream protected report: ' + err.message,
      icon: 'error'
    });
    closeProtectedPdfViewer();
  }
}

function closeProtectedPdfViewer() {
  const modal = document.getElementById('protectedReportViewerModal');
  const frame = document.getElementById('protectedPdfFrame');
  const shield = document.getElementById('protectedScreenShield');
  if (modal) modal.style.display = 'none';
  if (frame) frame.src = 'about:blank';
  if (shield) shield.style.display = 'none';
}

function adminDownloadFromViewer() {
  if (!currentUser || currentUser.role !== 'admin') {
    showSwalToast('Download is reserved for administrators.', 'warning');
    return;
  }
  generatePDF();
}

function adminPrintFromViewer() {
  if (!currentUser || currentUser.role !== 'admin') {
    showSwalToast('Printing is reserved for administrators.', 'warning');
    return;
  }
  const frame = document.getElementById('protectedPdfFrame');
  try {
    if (frame && frame.contentWindow) {
      frame.contentWindow.print();
    } else {
      window.print();
    }
  } catch {
    window.print();
  }
}

window.openProtectedPdfViewer = openProtectedPdfViewer;
window.closeProtectedPdfViewer = closeProtectedPdfViewer;
window.adminDownloadFromViewer = adminDownloadFromViewer;
window.adminPrintFromViewer = adminPrintFromViewer;

async function generatePDF() {
  const auditId = currentAuditId || currentAuditData?.audit?.id;
  if (!auditId) {
    showSwalAlert({
      title: 'No Audit Selected',
      text: 'Please select or run an SEO audit before generating a PDF report.',
      icon: 'warning'
    });
    return;
  }
  if (!authToken) {
    showSwalToast('Please sign in or register to generate PDF reports.', 'info');
    openAuthModal('login', () => generatePDF());
    return;
  }

  // Normal users cannot download PDF reports — redirect to protected viewer
  if (currentUser && currentUser.role !== 'admin') {
    showSwalAlert({
      title: 'Administrator Feature',
      text: 'Report download is available to administrators only. You can view the report in the protected viewer.',
      icon: 'info'
    });
    openProtectedPdfViewer(auditId);
    return;
  }

  const btn = document.getElementById('genPdfBtn');
  const statusEl = document.getElementById('pdfDownloadStatus');
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating PDF Report...';
    btn.disabled = true;
  }
  try {
    showSwalToast('Generating multi-page enterprise PDF report...', 'info');
    const res = await fetch(`/api/reports/pdf/${auditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (data.success && data.report && data.report.url) {
      const downloadUrl = `${data.report.url}?token=${encodeURIComponent(authToken)}`;
      window.open(downloadUrl, '_blank');
      const sizeKb = Math.round((data.report.size || 0) / 1024);
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = `
          <div style="background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 8px; padding: 0.6rem 0.75rem; font-size: 0.8rem; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
            <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #F8FAFC;">
              <i class="fa-solid fa-circle-check" style="color: #38BDF8; margin-right: 0.35rem;"></i>
              <strong>${escapeHtml(data.report.filename)}</strong> <span style="color: #94A3B8;">(${sizeKb} KB)</span>
            </div>
            <a href="${downloadUrl}" target="_blank" download class="btn btn-sm btn-outline-primary" style="padding: 0.2rem 0.6rem; font-size: 0.75rem; text-decoration: none; flex-shrink: 0;">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Open
            </a>
          </div>
        `;
      }
      showSwalAlert({
        title: 'PDF Report Generated!',
        html: `Your report <strong>${escapeHtml(data.report.filename)}</strong> (${sizeKb} KB) is ready for download.`,
        icon: 'success',
        confirmButtonText: 'Great!'
      });
    } else {
      showSwalAlert({
        title: 'PDF Generation Failed',
        text: data.error || 'Could not generate PDF report. Please ensure audit crawl data is complete.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Export Error',
      text: 'PDF generation encountered a network error: ' + err.message,
      icon: 'error'
    });
  } finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}

// ─── SiteVerve Content Protection: Copy/Paste & Screenshot Deterrence ───────

function initSiteVerveContentProtection() {
  const isProtectedArea = (target) => {
    if (!target) return false;
    return Boolean(target.closest && target.closest('#protectedReportViewerModal, #view-reports-export, .protected-report-content'));
  };

  const isModalOpen = () => {
    const modal = document.getElementById('protectedReportViewerModal');
    return Boolean(modal && modal.style.display === 'flex');
  };

  // 1. Copy / Cut / Paste Interception for Normal Users
  ['copy', 'cut', 'paste'].forEach(eventType => {
    document.addEventListener(eventType, (e) => {
      if (currentUser && currentUser.role === 'admin') return; // Admins exempt
      if (isProtectedArea(e.target) || isModalOpen()) {
        e.preventDefault();
        if (e.clipboardData) e.clipboardData.clearData();
        showToast('Clipboard operations on protected reports are restricted.', 'warning');
      }
    }, true);
  });

  // 2. Context Menu (Right Click) Interception for Normal Users
  document.addEventListener('contextmenu', (e) => {
    if (currentUser && currentUser.role === 'admin') return; // Admins exempt
    if (isProtectedArea(e.target) || isModalOpen()) {
      e.preventDefault();
      showToast('Right-click context menu is restricted on protected reports.', 'info');
    }
  }, true);

  // 3. Keyboard Shortcut Protection (Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+P, Ctrl+S, Ctrl+U)
  document.addEventListener('keydown', (e) => {
    if (currentUser && currentUser.role === 'admin') return; // Admins exempt
    const inProtected = isProtectedArea(e.target) || isModalOpen();
    if (!inProtected) return;

    const isCtrlOrMeta = e.ctrlKey || e.metaKey;
    const key = (e.key || '').toLowerCase();

    if (key === 'printscreen') {
      e.preventDefault();
      const shield = document.getElementById('protectedScreenShield');
      if (shield) {
        shield.style.display = 'flex';
        setTimeout(() => { if (!document.hidden && document.hasFocus()) shield.style.display = 'none'; }, 2000);
      }
      showToast('Screen capture on protected reports is restricted.', 'warning');
      return;
    }

    if (isCtrlOrMeta && ['c', 'v', 'x', 'a', 'p', 's', 'u'].includes(key)) {
      e.preventDefault();
      e.stopPropagation();
      if (key === 'c' || key === 'x') {
        showToast('Copying protected report content is restricted.', 'warning');
      } else if (key === 'v') {
        showToast('Paste action on protected report content is restricted.', 'warning');
      } else if (key === 'p') {
        showToast('Printing protected reports is restricted to administrators.', 'warning');
      } else if (key === 's') {
        showToast('Saving protected reports is restricted.', 'warning');
      }
    }
  }, true);

  // 4. Screenshot Deterrence: Window Blur & Visibility Shield
  const updateShieldState = () => {
    const shield = document.getElementById('protectedScreenShield');
    if (!shield) return;
    if (isModalOpen() && (!currentUser || currentUser.role !== 'admin')) {
      if (document.hidden || !document.hasFocus()) {
        shield.style.display = 'flex';
      } else {
        shield.style.display = 'none';
      }
    } else {
      shield.style.display = 'none';
    }
  };

  window.addEventListener('blur', updateShieldState);
  window.addEventListener('focus', () => {
    const shield = document.getElementById('protectedScreenShield');
    if (shield) shield.style.display = 'none';
  });
  document.addEventListener('visibilitychange', updateShieldState);
}
window.initSiteVerveContentProtection = initSiteVerveContentProtection;
window.initSiteServeContentProtection = initSiteVerveContentProtection;

async function generateExcel() {
  const auditId = currentAuditId || currentAuditData?.audit?.id;
  if (!auditId) {
    showSwalAlert({
      title: 'No Audit Selected',
      text: 'Please select or run an SEO audit before generating an Excel workbook.',
      icon: 'warning'
    });
    return;
  }
  if (!authToken) {
    showSwalToast('Please sign in or register to download Excel workbooks.', 'info');
    const notice = document.getElementById('authNoticeBanner');
    if (notice) {
      notice.style.display = 'block';
      const text = document.getElementById('authNoticeText');
      if (text) text.textContent = 'Please sign in or create an account to export comprehensive Excel workbooks.';
    }
    openAuthModal('login', () => generateExcel());
    return;
  }
  const btn = document.getElementById('genExcelBtn');
  const statusEl = document.getElementById('excelDownloadStatus');
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating Excel...';
    btn.disabled = true;
  }
  try {
    showSwalToast('Compiling Excel workbook export...', 'info');
    const res = await fetch(`/api/reports/excel/${auditId}`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (data.success && data.report) {
      const downloadUrl = `${data.report.url}?token=${encodeURIComponent(authToken)}`;
      window.open(downloadUrl, '_blank');
      const sizeKb = Math.round((data.report.size || 0) / 1024);
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = `
          <div style="background: rgba(34, 197, 94, 0.1); border: 1px solid rgba(34, 197, 94, 0.3); border-radius: 8px; padding: 0.6rem 0.75rem; font-size: 0.8rem; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
            <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #F8FAFC;">
              <i class="fa-solid fa-circle-check" style="color: #22C55E; margin-right: 0.35rem;"></i>
              <strong>${escapeHtml(data.report.filename)}</strong> <span style="color: #94A3B8;">(${sizeKb} KB)</span>
            </div>
            <a href="${downloadUrl}" target="_blank" download class="btn btn-sm btn-outline-primary" style="padding: 0.2rem 0.6rem; font-size: 0.75rem; text-decoration: none; flex-shrink: 0;">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Open
            </a>
          </div>
        `;
      }
      showSwalAlert({
        title: 'Excel Workbook Ready!',
        html: `Your workbook <strong>${escapeHtml(data.report.filename)}</strong> (${sizeKb} KB) has been downloaded.`,
        icon: 'success',
        confirmButtonText: 'Done'
      });
    } else {
      showSwalAlert({
        title: 'Excel Generation Failed',
        text: data.error || 'Excel workbook export failed.',
        icon: 'error'
      });
    }
  } catch (err) {
    showSwalAlert({
      title: 'Export Error',
      text: 'Excel generation encountered an error: ' + err.message,
      icon: 'error'
    });
  } finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}

function exportTasks(format = 'json') {
  const auditId = currentAuditId || currentAuditData?.audit?.id;
  if (!auditId) {
    showSwalAlert({
      title: 'No Audit Selected',
      text: 'Please select an audit first before exporting developer tasks.',
      icon: 'warning'
    });
    return;
  }
  if (!authToken) {
    showSwalToast('Please sign in or register to export developer tasks.', 'info');
    const notice = document.getElementById('authNoticeBanner');
    if (notice) {
      notice.style.display = 'block';
      const text = document.getElementById('authNoticeText');
      if (text) text.textContent = 'Please sign in or create an account to export developer tasks.';
    }
    openAuthModal('login', () => exportTasks(format));
    return;
  }
  window.open(`/api/reports/tasks/export/${auditId}?format=${format}&token=${encodeURIComponent(authToken)}`, '_blank');
  showSwalToast(`Downloading developer tasks (${format.toUpperCase()})...`, 'success');
}

// ─── 9. Settings ────────────────────────────────────────────────────────────

const AI_PROVIDER_CONFIGS = {
  groq: {
    name: 'Groq',
    defaultModel: 'openai/gpt-oss-120b',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyPlaceholder: '••••••••••••••••'
  },
  openai: {
    name: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    baseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: '••••••••••••••••'
  },
  anthropic: {
    name: 'Anthropic',
    defaultModel: 'claude-3-haiku-20240307',
    baseUrl: 'https://api.anthropic.com/v1',
    keyPlaceholder: '••••••••••••••••'
  },
  gemini: {
    name: 'Google Gemini',
    defaultModel: 'gemini-flash-latest',
    baseUrl: 'https://generativelanguage.googleapis.com',
    keyPlaceholder: '••••••••••••••••'
  }
};

async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    const data = await res.json();
    if (!data.success) return;

    const s = data.settings;
    const provider = s.ai_provider || 'openai';
    const cfg = AI_PROVIDER_CONFIGS[provider] || AI_PROVIDER_CONFIGS.openai;

    const providerSelect = document.getElementById('settingAiProvider');
    if (providerSelect) providerSelect.value = provider;

    const modelInput = document.getElementById('settingAiModel');
    if (modelInput) modelInput.value = s.ai_model || cfg.defaultModel;

    const baseUrlInput = document.getElementById('settingAiBaseUrl');
    if (baseUrlInput) baseUrlInput.value = cfg.baseUrl;

    if (s.max_pages_default) document.getElementById('settingMaxPages').value = s.max_pages_default;
    if (s.crawl_delay_ms) document.getElementById('settingCrawlDelay').value = s.crawl_delay_ms;
  } catch { }
}

function handleAiProviderChange(provider) {
  const cfg = AI_PROVIDER_CONFIGS[provider] || AI_PROVIDER_CONFIGS.groq;
  const modelInput = document.getElementById('settingAiModel');
  const baseUrlInput = document.getElementById('settingAiBaseUrl');
  const keyInput = document.getElementById('settingAiApiKey');

  if (modelInput) modelInput.value = cfg.defaultModel;
  if (baseUrlInput) baseUrlInput.value = cfg.baseUrl;
  if (keyInput) keyInput.placeholder = cfg.keyPlaceholder;
}

async function handleSaveAISettings(e) {
  e.preventDefault();
  const provider = document.getElementById('settingAiProvider')?.value;
  const apiKey = document.getElementById('settingAiApiKey')?.value?.trim();
  const model = document.getElementById('settingAiModel')?.value?.trim();

  if (!provider) {
    showSwalAlert({
      title: 'Provider Required',
      text: 'Please select an AI provider (Groq, OpenAI, Anthropic, or Google Gemini).',
      icon: 'warning'
    });
    return;
  }

  if (!model) {
    highlightInvalidInput('settingAiModel');
    showSwalAlert({
      title: 'Model Name Required',
      text: 'Please specify the model identifier to use (e.g. gpt-4o-mini, gemini-1.5-flash).',
      icon: 'warning'
    });
    return;
  }

  const btn = e.target.querySelector('[type="submit"]');
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
    btn.disabled = true;
  }

  try {
    if (apiKey) {
      await fetch(`/api/settings/providers/${provider}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey, is_enabled: 1 })
      });
    }
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ai_provider: provider,
        ai_model: model,
        ai_enabled: '1'
      })
    });
    showSwalAlert({
      title: 'AI Settings Updated',
      text: `AI Intelligence provider set to ${provider.toUpperCase()} with model ${model}.`,
      icon: 'success'
    });
  } catch (err) {
    showSwalAlert({
      title: 'Save Failed',
      text: 'Error saving AI configuration: ' + err.message,
      icon: 'error'
    });
  } finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}

async function testAiConnection() {
  const provider = document.getElementById('settingAiProvider').value;
  const apiKey = document.getElementById('settingAiApiKey').value.trim();
  const model = document.getElementById('settingAiModel').value.trim();
  const resultDiv = document.getElementById('aiTestResult');
  const cfg = AI_PROVIDER_CONFIGS[provider] || { name: provider };
  const providerDisplayName = cfg.name || provider;

  resultDiv.innerHTML = `<span style="color:var(--primary-dark); font-weight:600;"><i class="fa-solid fa-spinner fa-spin"></i> Testing ${escapeHtml(providerDisplayName)} connection...</span>`;
  try {
    const res = await fetch(`/api/settings/providers/${provider}/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, model })
    });
    const data = await res.json();
    if (data.ok) {
      const responseTime = data.responseTimeMs ? ` (${data.responseTimeMs}ms)` : '';
      const tokens = data.tokens ? ` • ${data.tokens} tokens` : '';
      resultDiv.innerHTML = `
        <div style="background: var(--low-bg); border: 1px solid var(--low-border); border-radius: 8px; padding: 0.75rem 1rem; margin-top: 0.5rem;">
          <div style="font-weight: 700; font-size: 0.92rem; margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.4rem; color: var(--low);">
            <i class="fa-solid fa-circle-check"></i> ✓ ${escapeHtml(data.provider || providerDisplayName)} connection successful
          </div>
          <div style="font-size: 0.82rem; line-height: 1.4; color: var(--secondary);">
            <span><strong>Provider:</strong> ${escapeHtml(data.provider || providerDisplayName)}</span> &bull; 
            <span><strong>Model:</strong> ${escapeHtml(data.model || model || cfg.defaultModel)}</span> &bull; 
            <span><strong>Status:</strong> Connected${responseTime}${tokens}</span>
          </div>
        </div>`;
      showSwalToast(`${providerDisplayName} API verified successfully!`, 'success');
    } else {
      const safeError = escapeHtml(data.error || 'Connection failed');
      resultDiv.innerHTML = `
        <div style="background: var(--critical-bg); border: 1px solid var(--critical-border); border-radius: 8px; padding: 0.75rem 1rem; margin-top: 0.5rem;">
          <div style="font-weight: 700; font-size: 0.92rem; margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.4rem; color: var(--critical);">
            <i class="fa-solid fa-circle-xmark"></i> ✕ ${escapeHtml(data.provider || providerDisplayName)} connection failed
          </div>
          <div style="font-size: 0.82rem; line-height: 1.4; color: var(--text-muted);">
            <span><strong>Error:</strong> ${safeError}</span>
          </div>
        </div>`;
      showSwalAlert({
        title: 'Connection Test Failed',
        text: data.error || 'Could not connect to provider API. Please verify the API key.',
        icon: 'error'
      });
    }
  } catch (err) {
    resultDiv.innerHTML = `
      <div style="background: var(--critical-bg); border: 1px solid var(--critical-border); border-radius: 8px; padding: 0.75rem 1rem; margin-top: 0.5rem;">
        <div style="font-weight: 700; font-size: 0.92rem; margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.4rem; color: var(--critical);">
          <i class="fa-solid fa-circle-xmark"></i> ✕ ${escapeHtml(providerDisplayName)} connection failed
        </div>
        <div style="font-size: 0.82rem; color: var(--text-muted);">
          <span><strong>Error:</strong> ${escapeHtml(err.message)}</span>
        </div>
      </div>`;
  }
}

async function handleSaveCrawlSettings(e) {
  e.preventDefault();
  const maxPages = parseInt(document.getElementById('settingMaxPages')?.value);
  const crawlDelay = parseInt(document.getElementById('settingCrawlDelay')?.value);

  if (isNaN(maxPages) || maxPages < 1 || maxPages > 1000) {
    highlightInvalidInput('settingMaxPages');
    showSwalAlert({
      title: 'Invalid Page Limit',
      text: 'Default max pages must be a number between 1 and 1000.',
      icon: 'warning'
    });
    return;
  }

  if (isNaN(crawlDelay) || crawlDelay < 0) {
    highlightInvalidInput('settingCrawlDelay');
    showSwalAlert({
      title: 'Invalid Crawl Delay',
      text: 'Crawl delay must be 0 ms or greater.',
      icon: 'warning'
    });
    return;
  }

  const btn = e.target.querySelector('[type="submit"]');
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
    btn.disabled = true;
  }

  try {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        max_pages_default: maxPages,
        crawl_delay_ms: crawlDelay,
        score_weight_technical: document.getElementById('settingWeightTechnical')?.value || '35',
        score_weight_onpage: document.getElementById('settingWeightOnpage')?.value || '35'
      })
    });
    showSwalAlert({
      title: 'Crawl Settings Saved',
      text: 'Default crawler concurrency, polite delay, and scoring algorithm weights successfully saved.',
      icon: 'success'
    });
  } catch (err) {
    showSwalAlert({
      title: 'Save Failed',
      text: 'Error saving crawl settings: ' + err.message,
      icon: 'error'
    });
  } finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}

// ─── Modal Helpers ──────────────────────────────────────────────────────────

function openNewAuditModal() {
  document.getElementById('newAuditModal').classList.add('show');
}

function closeNewAuditModal() {
  document.getElementById('newAuditModal').classList.remove('show');
}

// ─── Utilities ──────────────────────────────────────────────────────────────

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .split("'").join('&#39;');
}

// Explicit global exposure for inline HTML event handlers
window.renderScoreTransparency = renderScoreTransparency;
window.navigate = navigate;
window.switchAudit = switchAudit;
window.deleteAudit = deleteAudit;
window.loadAudits = loadAudits;
window.setAuditMode = setAuditMode;
window.setModalAuditMode = setModalAuditMode;
window.switchSerpView = switchSerpView;
window.renderSerpPreview = renderSerpPreview;
window.renderHeadingsTree = renderHeadingsTree;
window.renderKeywordDensity = renderKeywordDensity;
window.renderSocialPreview = renderSocialPreview;
window.handleQuickAudit = handleQuickAudit;
window.handleFullAudit = handleFullAudit;
window.startSampleAudit = startSampleAudit;
window.openNewAuditModal = openNewAuditModal;
window.closeNewAuditModal = closeNewAuditModal;
window.openPageInspector = openPageInspector;
window.closePageInspector = closePageInspector;
window.switchInspectorTab = switchInspectorTab;
window.switchHealthTab = switchHealthTab;
window.generateAiTitles = generateAiTitles;
window.generateAiMeta = generateAiMeta;
window.triggerAIAnalysis = triggerAIAnalysis;
window.generatePDF = generatePDF;
window.generateExcel = generateExcel;
window.exportTasks = exportTasks;
window.handleSaveAISettings = handleSaveAISettings;
window.handleAiProviderChange = handleAiProviderChange;
window.testAiConnection = testAiConnection;
window.handleSaveCrawlSettings = handleSaveCrawlSettings;
window.handleChatSubmit = handleChatSubmit;
window.sendChatPrompt = sendChatPrompt;
window.showAuditOverlay = showAuditOverlay;
window.hideAuditOverlay = hideAuditOverlay;
window.showToast = showToast;
window.openCategoryModal = openCategoryModal;
window.closeCategoryModal = closeCategoryModal;
window.filterIssuesByCategoryFromModal = filterIssuesByCategoryFromModal;
window.updateReportsView = updateReportsView;

// ─── Export Normalized JSON ──────────────────────────────────────────────────
function exportNormalizedJson() {
  if (!currentAuditId) {
    showSwalAlert({
      title: 'No Audit Selected',
      text: 'Please select or run an audit first before exporting normalized JSON data.',
      icon: 'warning'
    });
    return;
  }
  if (!authToken) {
    showSwalToast('Please sign in to export normalized JSON audit.', 'info');
    openAuthModal('login', () => exportNormalizedJson());
    return;
  }
  window.location.href = `/api/reports/json/${currentAuditId}?token=${encodeURIComponent(authToken)}`;
}
window.exportNormalizedJson = exportNormalizedJson;

// Explicit global auth & popup exports
window.checkAuthStatus = checkAuthStatus;
window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.handleLoginSubmit = handleLoginSubmit;
window.handleRegisterSubmit = handleRegisterSubmit;
window.handleLogout = handleLogout;
window.formatSafeDate = formatSafeDate;
window.showSwalAlert = showSwalAlert;
window.showSwalToast = showSwalToast;
window.showSwalConfirm = showSwalConfirm;
window.showSwalForgotPassword = showSwalForgotPassword;
window.showSwalTerms = showSwalTerms;
window.showSwalPrivacy = showSwalPrivacy;
window.validateLoginForm = validateLoginForm;
window.validateRegisterForm = validateRegisterForm;
window.validateAuditUrl = validateAuditUrl;

// ─── Competitor Benchmarking Functions ──────────────────────────────────────
async function loadCompetitorView() {
  const targetInput = document.getElementById('compTargetDisplay');
  const select = document.getElementById('compAuditSelect');

  if (currentAuditData?.audit && targetInput) {
    targetInput.value = `${currentAuditData.audit.domain || currentAuditData.audit.url} (Score: ${currentAuditData.audit.overall_score || 0})`;
  }

  try {
    const res = await fetch('/api/audits');
    const data = await res.json();
    if (data.success && select) {
      const otherAudits = (data.audits || []).filter(a => a.id !== currentAuditId && (a.status === 'completed' || a.status === 'partial'));
      select.innerHTML = '<option value="">Select audited competitor...</option>' +
        otherAudits.map(a => `<option value="${a.id}">${escapeHtml(a.domain || a.url)} (Score: ${a.overall_score || 0})</option>`).join('');
    }
  } catch (e) {
    console.warn('Error loading competitor audits:', e);
  }
}
window.loadCompetitorView = loadCompetitorView;

async function handleCompetitorSelect(compAuditId) {
  if (!compAuditId || !currentAuditId) return;
  try {
    showSwalToast('Calculating competitor comparative matrix...', 'info');
    const res = await fetch(`/api/audits/${currentAuditId}/competitor-compare/${compAuditId}`);
    const data = await res.json();
    if (data.success && data.comparison) {
      renderCompetitorMatrix(data.comparison);
      await fetchCompetitorGaps(compAuditId);
    } else {
      showSwalAlert({
        title: 'Comparison Failed',
        text: data.error || 'Failed to compare with selected competitor audit.',
        icon: 'error'
      });
    }
  } catch (e) {
    showSwalAlert({
      title: 'Comparison Error',
      text: 'Error comparing audits: ' + e.message,
      icon: 'error'
    });
  }
}
window.handleCompetitorSelect = handleCompetitorSelect;

async function crawlAndCompareCompetitor() {
  const urlInput = document.getElementById('compNewUrlInput');
  const btn = document.getElementById('compCrawlBtn');
  const competitorUrl = (urlInput?.value || '').trim();

  if (!currentAuditId) {
    showSwalAlert({
      title: 'No Target Audit Selected',
      text: 'Please run or select a target website audit first before benchmarking a competitor against it.',
      icon: 'warning'
    });
    return;
  }

  const validation = validateAuditUrl(competitorUrl, activeAuditMode, 'compNewUrlInput');
  if (!validation.isValid) {
    return;
  }

  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Auditing Competitor...';
    btn.disabled = true;
  }

  try {
    showSwalToast(`Starting competitor audit for ${validation.url}...`, 'info', 4000);
    const res = await fetch(`/api/audits/${currentAuditId}/competitor-crawl`, {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ competitorUrl: validation.url, maxPages: 15 })
    });
    const data = await res.json();
    if (!data.success) {
      showSwalAlert({
        title: 'Competitor Crawl Failed',
        text: data.error || 'Failed to crawl and benchmark competitor.',
        icon: 'error'
      });
      if (btn) { btn.innerHTML = orig; btn.disabled = false; }
      return;
    }

    if (data.comparison) {
      showSwalAlert({
        title: 'Competitor Analysis Complete!',
        text: `Comparative benchmark matrix generated for ${validation.url}.`,
        icon: 'success'
      });
      renderCompetitorMatrix(data.comparison);
      loadAudits();
      if (btn) { btn.innerHTML = orig; btn.disabled = false; }
      return;
    }

    // Async polling mode
    const compAuditId = data.competitorAuditId;
    let pollCount = 0;
    const maxPolls = 60;
    const interval = setInterval(async () => {
      pollCount++;
      try {
        const pRes = await fetch(`/api/audits/${compAuditId}/progress`, {
          headers: getAuthHeaders(),
          credentials: 'include'
        });
        const pData = await pRes.json();
        const p = pData.progress || {};

        if (btn) {
          const pg = p.pages_analyzed || 0;
          const maxP = p.max_pages || 15;
          btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Crawling ${pg}/${maxP}...`;
        }

        if (p.status === 'completed' || p.status === 'partial' || pollCount >= maxPolls) {
          clearInterval(interval);
          const cRes = await fetch(`/api/audits/${currentAuditId}/competitor-compare/${compAuditId}`, {
            headers: getAuthHeaders(),
            credentials: 'include'
          });
          const cData = await cRes.json();
          if (cData.success && cData.comparison) {
            showSwalAlert({
              title: 'Competitor Analysis Complete!',
              text: `Comparative benchmark matrix generated for ${validation.url}.`,
              icon: 'success'
            });
            renderCompetitorMatrix(cData.comparison);
            loadAudits();
          } else {
            showSwalAlert({
              title: 'Competitor Crawl Finished',
              text: 'Competitor audit finished. Reloading matrix.',
              icon: 'info'
            });
            loadAudits();
          }
          if (btn) { btn.innerHTML = orig; btn.disabled = false; }
        } else if (p.status === 'failed') {
          clearInterval(interval);
          showSwalAlert({
            title: 'Competitor Crawl Failed',
            text: p.error_message || 'Competitor crawl failed.',
            icon: 'error'
          });
          if (btn) { btn.innerHTML = orig; btn.disabled = false; }
        }
      } catch (err) {
        // Continue polling on transient errors
      }
    }, 1500);
  } catch (e) {
    showSwalAlert({
      title: 'Connection Error',
      text: 'Error crawling competitor: ' + e.message,
      icon: 'error'
    });
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}
window.crawlAndCompareCompetitor = crawlAndCompareCompetitor;

function renderCompetitorMatrix(comp) {
  const area = document.getElementById('competitorResultsArea');
  if (!area) return;
  area.style.display = 'block';

  const s = comp.summary;
  const kpiGrid = document.getElementById('competitorKpiGrid');
  if (kpiGrid) {
    kpiGrid.innerHTML = `
      <div class="stat-card" style="border-left: 4px solid var(--primary-dark);">
        <span class="stat-title">Overall SEO Score</span>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:0.4rem;">
          <div>
            <small style="color:var(--secondary); display:block;">Your Site</small>
            <strong style="font-size:1.5rem; color:var(--text-dark);">${s.target.overallScore}</strong>
          </div>
          <div style="font-size:1.1rem; color:${s.scoreDelta >= 0 ? 'var(--low)' : 'var(--critical)'}; font-weight:700;">
            ${s.scoreDelta >= 0 ? '+' + s.scoreDelta : s.scoreDelta}
          </div>
          <div style="text-align:right;">
            <small style="color:var(--secondary); display:block;">Competitor</small>
            <strong style="font-size:1.5rem; color:var(--text-dark);">${s.competitor.overallScore}</strong>
          </div>
        </div>
      </div>

      <div class="stat-card" style="border-left: 4px solid var(--primary);">
        <span class="stat-title">Pages Crawled</span>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:0.4rem;">
          <div>
            <small style="color:var(--secondary); display:block;">Your Site</small>
            <strong style="font-size:1.35rem; color:var(--text-dark);">${s.target.pagesCrawled}</strong>
          </div>
          <div style="text-align:right;">
            <small style="color:var(--secondary); display:block;">Competitor</small>
            <strong style="font-size:1.35rem; color:var(--text-dark);">${s.competitor.pagesCrawled}</strong>
          </div>
        </div>
      </div>

      <div class="stat-card" style="border-left: 4px solid var(--critical);">
        <span class="stat-title">Total Issues Found</span>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:0.4rem;">
          <div>
            <small style="color:var(--secondary); display:block;">Your Site</small>
            <strong style="font-size:1.35rem; color:${s.target.totalIssues <= s.competitor.totalIssues ? 'var(--low)' : 'var(--critical)'};">${s.target.totalIssues}</strong>
          </div>
          <div style="text-align:right;">
            <small style="color:var(--secondary); display:block;">Competitor</small>
            <strong style="font-size:1.35rem; color:var(--text-dark);">${s.competitor.totalIssues}</strong>
          </div>
        </div>
      </div>

      <div class="stat-card" style="border-left: 4px solid var(--low);">
        <span class="stat-title">Average Server Speed</span>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:0.4rem;">
          <div>
            <small style="color:var(--secondary); display:block;">Your Site</small>
            <strong style="font-size:1.35rem; color:var(--text-dark);">${s.target.avgResponseTimeMs}ms</strong>
          </div>
          <div style="text-align:right;">
            <small style="color:var(--secondary); display:block;">Competitor</small>
            <strong style="font-size:1.35rem; color:var(--text-dark);">${s.competitor.avgResponseTimeMs}ms</strong>
          </div>
        </div>
      </div>
    `;
  }

  const badge = document.getElementById('competitorWinnerBadge');
  if (badge) {
    if (s.winner === 'target') {
      badge.className = 'pill badge-low';
      badge.innerHTML = `<i class="fa-solid fa-trophy"></i> Leading (+${s.scoreDelta} pts)`;
    } else {
      badge.className = 'pill badge-critical';
      badge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Trailing (${s.scoreDelta} pts)`;
    }
  }

  const tHead = document.getElementById('compMatrixTargetHeader');
  const cHead = document.getElementById('compMatrixCompetitorHeader');
  if (tHead) tHead.textContent = s.target.domain || 'Your Site';
  if (cHead) cHead.textContent = s.competitor.domain || 'Competitor';

  const tbody = document.getElementById('competitorMatrixTbody');
  if (tbody && comp.matrix) {
    tbody.innerHTML = comp.matrix.map(m => {
      const diffStr = m.difference > 0 ? `+${m.difference}` : `${m.difference}`;
      const diffColor = m.difference > 0 ? 'var(--low)' : (m.difference < 0 ? 'var(--critical)' : 'var(--secondary)');
      const leaderBadge = m.leader === 'target'
        ? '<span class="pill badge-low"><i class="fa-solid fa-check"></i> You Win</span>'
        : (m.leader === 'competitor'
            ? '<span class="pill badge-critical"><i class="fa-solid fa-arrow-down"></i> Competitor Wins</span>'
            : '<span class="pill badge-info">Tie</span>');

      return `
        <tr>
          <td><strong>${escapeHtml(m.label)}</strong></td>
          <td style="text-align:center; color:var(--secondary);">${m.weight}%</td>
          <td style="text-align:center; font-weight:700; color:${m.targetScore >= 80 ? 'var(--low)' : 'var(--text-dark)'};">${m.targetScore}/100</td>
          <td style="text-align:center; font-weight:700; color:${m.competitorScore >= 80 ? 'var(--low)' : 'var(--text-dark)'};">${m.competitorScore}/100</td>
          <td style="text-align:center; font-weight:700; color:${diffColor};">${diffStr}</td>
          <td style="text-align:center;">${leaderBadge}</td>
        </tr>`;
    }).join('');
  }

  const recContainer = document.getElementById('competitorRecommendationsContainer');
  if (recContainer) {
    const recs = comp.insights?.recommendations || [];
    if (recs.length === 0) {
      recContainer.innerHTML = '<div style="color:var(--low); font-weight:600; padding:1rem;"><i class="fa-solid fa-circle-check"></i> Outstanding! Your website outscores or matches the competitor across all evaluated SEO metrics.</div>';
    } else {
      recContainer.innerHTML = recs.map(r => `
        <div style="background:var(--card-bg); border-left:4px solid ${r.priority === 'high' ? 'var(--critical)' : 'var(--high)'}; border-radius:8px; padding:0.85rem 1.25rem; border:1px solid var(--border);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem;">
            <span class="pill ${r.priority === 'high' ? 'badge-critical' : 'badge-high'}" style="font-size:0.72rem; text-transform:uppercase;">${r.area}</span>
          </div>
          <p style="font-size:0.85rem; color:var(--secondary); margin-bottom:0.5rem; line-height:1.4;">${escapeHtml(r.insight)}</p>
          <div style="background:rgba(14, 165, 233, 0.08); padding:0.5rem 0.75rem; border-radius:6px; font-size:0.82rem; color:var(--primary-dark);">
            <strong><i class="fa-solid fa-wand-magic-sparkles"></i> Strategic Fix:</strong> ${escapeHtml(r.action)}
          </div>
        </div>`).join('');
    }
  }
}

// ─── Historical Progression Functions ───────────────────────────────────────
async function loadHistoryView() {
  const baseSelect = document.getElementById('historyBaselineSelect');
  const currSelect = document.getElementById('historyCurrentSelect');

  try {
    const res = await fetch('/api/audits');
    const data = await res.json();
    if (data.success && data.audits) {
      const completed = data.audits.filter(a => a.status === 'completed' || a.status === 'partial');
      const opts = completed.map(a =>
        `<option value="${a.id}">${escapeHtml(a.domain || a.url)} — Score: ${a.overall_score || 0} (${new Date(a.created_at).toLocaleDateString()})</option>`
      ).join('');

      if (baseSelect) baseSelect.innerHTML = '<option value="">Select baseline audit...</option>' + opts;
      if (currSelect) currSelect.innerHTML = '<option value="">Select comparison audit...</option>' + opts;

      if (completed.length >= 2) {
        if (baseSelect) baseSelect.value = completed[1].id;
        if (currSelect) currSelect.value = completed[0].id;
        runHistoryComparison(completed[1].id, completed[0].id);
      } else if (currentAuditId && baseSelect) {
        baseSelect.value = currentAuditId;
      }
    }
  } catch (e) {
    console.warn('Error loading history audits:', e);
  }
}
window.loadHistoryView = loadHistoryView;

function runHistoryComparisonFromUi() {
  const baseId = document.getElementById('historyBaselineSelect')?.value;
  const currId = document.getElementById('historyCurrentSelect')?.value;
  if (!baseId || !currId) {
    showToast('Please select both baseline and comparison audits.', 'warning');
    return;
  }
  if (baseId === currId) {
    showToast('Please select two different audit snapshots.', 'warning');
    return;
  }
  runHistoryComparison(baseId, currId);
}
window.runHistoryComparisonFromUi = runHistoryComparisonFromUi;

async function runHistoryComparison(id1, id2) {
  try {
    showToast('Comparing historical snapshots...', 'info');
    const res = await fetch(`/api/audits/compare/${id1}/${id2}`);
    const data = await res.json();
    if (data.success && data.comparison) {
      renderHistoryComparison(data.comparison);
    } else {
      showToast(data.error || 'Failed to compare historical snapshots', 'error');
    }
  } catch (e) {
    showToast('History comparison error: ' + e.message, 'error');
  }
}

function renderHistoryComparison(comp) {
  const area = document.getElementById('historyResultsArea');
  if (!area) return;
  area.style.display = 'block';

  const trajCard = document.getElementById('historyTrajectoryCard');
  if (trajCard) {
    const delta = comp.scores?.overall?.delta || 0;
    const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
    const deltaColor = delta > 0 ? 'var(--low)' : (delta < 0 ? 'var(--critical)' : 'var(--secondary)');

    trajCard.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
        <div>
          <span class="pill ${delta >= 0 ? 'badge-low' : 'badge-critical'}" style="margin-bottom:0.4rem;">
            <i class="fa-solid ${delta >= 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i> Overall Score Delta: ${deltaStr} pts
          </span>
          <h3 style="font-size:1.15rem; color:var(--text-dark); margin:0.3rem 0;">${escapeHtml(comp.trajectory || '')}</h3>
          <p style="font-size:0.85rem; color:var(--secondary); margin:0;">
            Comparing <strong>${escapeHtml(comp.baseline.url)}</strong> (${formatSafeDate(comp.baseline.crawledAt || comp.baseline.created_at)}) vs 
            <strong>${escapeHtml(comp.comparison.url)}</strong> (${formatSafeDate(comp.comparison.crawledAt || comp.comparison.created_at)})
          </p>
        </div>
        <div style="display:flex; gap:1.5rem; align-items:center;">
          <div style="text-align:center;">
            <small style="color:var(--secondary); display:block; font-size:0.75rem;">BASELINE</small>
            <strong style="font-size:1.5rem; color:var(--text-dark);">${comp.baseline.overallScore}</strong>
          </div>
          <i class="fa-solid fa-arrow-right" style="color:var(--border);"></i>
          <div style="text-align:center;">
            <small style="color:var(--secondary); display:block; font-size:0.75rem;">CURRENT</small>
            <strong style="font-size:1.5rem; color:${deltaColor};">${comp.comparison.overallScore}</strong>
          </div>
        </div>
      </div>
    `;
  }

  const catTbody = document.getElementById('historyCategoriesTbody');
  if (catTbody && comp.scores?.categories) {
    catTbody.innerHTML = Object.entries(comp.scores.categories).map(([k, c]) => {
      const dStr = c.delta > 0 ? `+${c.delta}` : `${c.delta}`;
      const dColor = c.delta > 0 ? 'var(--low)' : (c.delta < 0 ? 'var(--critical)' : 'var(--secondary)');
      const badge = c.status === 'improved'
        ? '<span class="pill badge-low"><i class="fa-solid fa-arrow-up"></i> Improved</span>'
        : (c.status === 'declined'
            ? '<span class="pill badge-critical"><i class="fa-solid fa-arrow-down"></i> Declined</span>'
            : '<span class="pill badge-info">Stable</span>');

      return `
        <tr>
          <td><strong>${escapeHtml(c.label || k)}</strong></td>
          <td style="text-align:center;">${c.baselineScore}/100</td>
          <td style="text-align:center; font-weight:700;">${c.currentScore}/100</td>
          <td style="text-align:center; font-weight:700; color:${dColor};">${dStr}</td>
          <td style="text-align:center;">${badge}</td>
        </tr>`;
    }).join('');
  }

  const resBadge = document.getElementById('historyResolvedCountBadge');
  const newBadge = document.getElementById('historyNewCountBadge');
  const regBadge = document.getElementById('historyRegressionCountBadge');

  if (resBadge) resBadge.textContent = comp.issues?.resolvedCount || 0;
  if (newBadge) newBadge.textContent = comp.issues?.newCount || 0;
  if (regBadge) regBadge.textContent = comp.issues?.regressionCount || 0;

  const resList = document.getElementById('historyResolvedList');
  const newList = document.getElementById('historyNewList');
  const regList = document.getElementById('historyRegressionList');

  if (resList) {
    const res = comp.issues?.resolved || [];
    resList.innerHTML = res.length === 0
      ? '<p style="color:var(--secondary); padding:0.5rem;">No resolved issues recorded.</p>'
      : res.map(i => `<div style="background:var(--card-bg); padding:0.45rem 0.6rem; border-radius:6px; border:1px solid var(--border);"><strong style="color:var(--low);"><i class="fa-solid fa-check"></i></strong> ${escapeHtml(i.title)}</div>`).join('');
  }

  if (newList) {
    const nw = comp.issues?.new || [];
    newList.innerHTML = nw.length === 0
      ? '<p style="color:var(--secondary); padding:0.5rem;">Zero new issues introduced!</p>'
      : nw.map(i => `<div style="background:var(--card-bg); padding:0.45rem 0.6rem; border-radius:6px; border:1px solid var(--border);"><strong style="color:var(--critical);"><i class="fa-solid fa-plus"></i></strong> ${escapeHtml(i.title)}</div>`).join('');
  }

  if (regList) {
    const rg = comp.issues?.regressions || [];
    regList.innerHTML = rg.length === 0
      ? '<p style="color:var(--secondary); padding:0.5rem;">Zero regressions detected.</p>'
      : rg.map(i => `<div style="background:var(--card-bg); padding:0.45rem 0.6rem; border-radius:6px; border:1px solid var(--border);"><strong style="color:var(--high);"><i class="fa-solid fa-triangle-exclamation"></i></strong> ${escapeHtml(i.reason)}</div>`).join('');
  }
}

// ─── Global Window Bindings for Audit CRUD & Management ─────────────────────
window.deleteAudit = deleteAudit;
window.deleteCurrentAudit = deleteCurrentAudit;
window.adminDeleteAudit = adminDeleteAudit;
window.openEditAuditModal = openEditAuditModal;
window.closeEditAuditModal = closeEditAuditModal;
window.handleEditAuditSubmit = handleEditAuditSubmit;
window.rerunCurrentAudit = rerunCurrentAudit;
window.rerunAudit = rerunAudit;
window.updateIssueStatus = updateIssueStatus;
window.resetAuditViews = resetAuditViews;
window.loadAudits = loadAudits;
window.switchAudit = switchAudit;
window.loadIssues = loadIssues;
window.renderIssuesList = renderIssuesList;
window.loadAdminAudits = loadAdminAudits;
window.loadAdminOverview = loadAdminOverview;

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1-5 CLIENT-SIDE HANDLERS & INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

// ─── 1. Keywords & SERP View ─────────────────────────────────────────────────

async function loadKeywordsAndSerpView() {
  const domainEl = document.getElementById('kwTargetDomain');
  if (domainEl) domainEl.textContent = currentAuditData?.audit?.domain || 'No audit selected';

  if (!currentAuditId) return;

  try {
    const [kwRes, serpRes] = await Promise.all([
      fetch(`/api/content/keywords/${currentAuditId}`, { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json()),
      fetch(`/api/content/serp/${currentAuditId}`, { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json())
    ]);

    const countStat = document.getElementById('kwCountStat');
    const mappedStat = document.getElementById('kwMappedStat');
    const serpStat = document.getElementById('kwSerpStat');
    const providerStat = document.getElementById('kwProviderStat');

    if (kwRes?.success) {
      if (countStat) countStat.textContent = kwRes.totalKeywords || 0;
      if (mappedStat) mappedStat.textContent = kwRes.mappedPages || 0;
      if (providerStat) providerStat.textContent = kwRes.provider || 'Heuristic';

      const tbody = document.getElementById('keywordsTableBody');
      if (tbody) {
        const kws = kwRes.keywords || [];
        if (kws.length === 0) {
          tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--secondary); padding:2rem;">No keywords researched yet. Click <strong>"Run Keyword Research"</strong> above.</td></tr>';
        } else {
          tbody.innerHTML = kws.map(k => `
            <tr>
              <td><strong>${escapeHtml(k.keyword)}</strong></td>
              <td><span class="pill badge-info">${escapeHtml(k.keyword_type || 'primary')}</span></td>
              <td><span class="pill badge-low">${escapeHtml(k.search_intent || 'mixed')}</span></td>
              <td>${k.volume ? Number(k.volume).toLocaleString() : '<span style="color:var(--secondary);">Estimate</span>'}</td>
              <td>${k.keyword_difficulty !== null && k.keyword_difficulty !== undefined ? k.keyword_difficulty + '/100' : '<span style="color:var(--secondary);">Estimate</span>'}</td>
              <td>${k.cpc ? '$' + Number(k.cpc).toFixed(2) : '<span style="color:var(--secondary);">Estimate</span>'}</td>
              <td style="max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(k.target_url || '')}">${escapeHtml(k.target_url || 'Unmapped')}</td>
              <td><span class="pill badge-primary">Active</span></td>
            </tr>
          `).join('');
        }
      }
    }

    if (serpRes?.success) {
      if (serpStat) serpStat.textContent = (serpRes.queries || []).reduce((acc, q) => acc + (q.features_detected ? JSON.parse(q.features_detected || '[]').length : 0), 0);

      const serpBox = document.getElementById('serpResultsContainer');
      if (serpBox) {
        const queries = serpRes.queries || [];
        if (queries.length === 0) {
          serpBox.innerHTML = '<div style="text-align:center; color:var(--secondary); padding:2rem;">Click <strong>"Run SERP Analysis"</strong> to inspect Featured Snippets, People Also Ask, and competitor presence for target queries.</div>';
        } else {
          serpBox.innerHTML = queries.map(q => {
            let features = [];
            try { features = JSON.parse(q.features_detected || '[]'); } catch (_) {}
            return `
              <div style="background:var(--card-bg); padding:1rem; border-radius:8px; border:1px solid var(--border); margin-bottom:1rem;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem; flex-wrap:wrap;">
                  <strong style="font-size:1.05rem; color:#38BDF8;"><i class="fa-solid fa-magnifying-glass"></i> "${escapeHtml(q.query)}"</strong>
                  <span class="pill badge-info">Provider: ${escapeHtml(q.provider || 'Heuristic')}</span>
                </div>
                <div style="margin-bottom:0.5rem;">
                  <span style="font-size:0.8rem; color:var(--secondary);">SERP Features Detected:</span>
                  <div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.25rem;">
                    ${features.length > 0 ? features.map(f => `<span class="pill badge-primary" style="font-size:0.75rem;">${escapeHtml(f.replace(/_/g, ' '))}</span>`).join('') : '<span style="color:var(--secondary); font-size:0.8rem;">Standard organic listings only</span>'}
                  </div>
                </div>
              </div>
            `;
          }).join('');
        }
      }
    }

    await fetchCannibalizationData();
  } catch (err) {
    console.warn('Keywords/SERP load warning:', err.message);
  }
}

async function triggerKeywordResearch() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  showToast('Running keyword research & discovery...', 'info');
  try {
    const res = await fetch(`/api/content/keywords/research/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());
    if (res.success) {
      showToast(`Discovered ${res.keywordsDiscovered || 0} keywords!`, 'low');
      loadKeywordsAndSerpView();
    } else {
      showToast(res.error || 'Failed to run keyword research', 'high');
    }
  } catch (e) {
    showToast(e.message, 'critical');
  }
}

async function triggerKeywordMapping() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  showToast('Mapping target keywords to crawled pages...', 'info');
  try {
    const res = await fetch(`/api/content/keywords/map/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());
    if (res.success) {
      showToast(`Successfully mapped ${res.mappedCount || 0} keywords to landing pages!`, 'low');
      loadKeywordsAndSerpView();
    } else {
      showToast(res.error || 'Mapping error', 'high');
    }
  } catch (e) {
    showToast(e.message, 'critical');
  }
}

async function triggerSERPAnalysis() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  showToast('Analyzing SERP landscape & features...', 'info');
  try {
    const res = await fetch(`/api/content/serp/analyze/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());
    if (res.success) {
      showToast('SERP features analyzed successfully!', 'low');
      loadKeywordsAndSerpView();
    } else {
      showToast(res.error || 'SERP analysis error', 'high');
    }
  } catch (e) {
    showToast(e.message, 'critical');
  }
}

// ─── 2. Content Studio Subtab Switcher ───────────────────────────────────────

function switchStudioTab(tabId, btn) {
  document.querySelectorAll('#view-content-studio .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');

  document.querySelectorAll('.studio-subtab').forEach(el => el.style.display = 'none');
  const target = document.getElementById(`studioTab-${tabId}`);
  if (target) target.style.display = 'block';

  if (tabId === 'workflows') loadWorkflowsList();
  if (tabId === 'intent' && currentAuditId) loadIntentView();
  if (tabId === 'refresh') populateRefreshPageDropdown();
}

function loadContentStudioView() {
  populateRefreshPageDropdown();
  loadWorkflowsList();
}

function populateRefreshPageDropdown() {
  const sel = document.getElementById('refreshPageSelect');
  if (!sel || !allPagesCache || allPagesCache.length === 0) return;
  sel.innerHTML = '<option value="">Select a crawled page...</option>' +
    allPagesCache.map(p => `<option value="${p.id}">${escapeHtml(p.url)} (${p.word_count || 0} words)</option>`).join('');
}

// ─── 3. The SEO Chain (§19) Execution ─────────────────────────────────────────

async function triggerSEOChain() {
  const kw = (document.getElementById('chainKeywordInput')?.value || '').trim();
  if (!kw) return showToast('Please enter a target keyword for the SEO Chain', 'high');

  const targetUrl = (document.getElementById('chainUrlInput')?.value || '').trim();
  const includeDraft = document.getElementById('chainIncludeDraft')?.checked || false;

  const container = document.getElementById('chainOutputContainer');
  if (container) {
    container.style.display = 'block';
    container.innerHTML = `
      <div class="card" style="text-align:center; padding:2rem;">
        <i class="fa-solid fa-spinner fa-spin" style="font-size:2rem; color:var(--primary); margin-bottom:1rem;"></i>
        <h4>Executing The 13-Step SEO Chain...</h4>
        <p style="color:var(--secondary); font-size:0.85rem;">Processing Search Intent, SERP Signals, Competitor Gaps, Content Brief, Internal Linking & Quality Verification</p>
      </div>`;
  }

  try {
    const res = await fetch('/api/content/chain/run', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ keyword: kw, targetUrl, auditId: currentAuditId, includeDraft })
    }).then(r => r.json());

    if (!res.success) {
      if (container) container.innerHTML = `<div class="card" style="color:var(--critical); padding:1.5rem;"><strong>Execution Error:</strong> ${escapeHtml(res.reason || res.error || 'Failed to complete SEO Chain')}</div>`;
      return;
    }

    const steps = res.chain?.steps || {};
    const stepKeys = Object.keys(steps);

    let html = `
      <div class="card mb-4" style="border-left:4px solid var(--primary); margin-bottom:1.5rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
          <div>
            <span class="pill badge-low"><i class="fa-solid fa-check"></i> Complete</span>
            <h3 style="margin:0.4rem 0 0 0;">SEO Chain: "${escapeHtml(kw)}"</h3>
          </div>
          <span class="pill badge-info">${stepKeys.length} of 13 Steps Executed</span>
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:1rem;">
    `;

    stepKeys.forEach(k => {
      const s = steps[k];
      html += `
        <div class="card" style="padding:1.25rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
            <div style="display:flex; align-items:center; gap:0.6rem;">
              <span style="background:var(--primary); color:#FFF; font-weight:800; font-size:0.75rem; width:24px; height:24px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center;">${s.step || '#'}</span>
              <strong style="font-size:1.05rem;">${escapeHtml(s.name || k)}</strong>
            </div>
            <span class="pill badge-low" style="font-size:0.72rem;">${escapeHtml(s.dataStatus || 'FACT')}</span>
          </div>
          <div style="font-size:0.88rem; color:var(--text); line-height:1.6;">
            ${formatStepContent(s)}
          </div>
        </div>
      `;
    });

    html += '</div>';
    if (container) container.innerHTML = html;
  } catch (err) {
    if (container) container.innerHTML = `<div class="card" style="color:var(--critical); padding:1.5rem;">Network Error: ${escapeHtml(err.message)}</div>`;
  }
}

function formatStepContent(step) {
  if (step.outline) {
    return '<strong>Structure Outline:</strong><ul style="margin:0.5rem 0 0 1.25rem;">' + step.outline.map(o => `<li><strong>${escapeHtml(o.level)}:</strong> ${escapeHtml(o.text)}</li>`).join('') + '</ul>';
  }
  if (step.questions) {
    return '<strong>Target Questions & Entities:</strong><ul style="margin:0.5rem 0 0 1.25rem;">' + (step.questions || []).map(q => `<li>${escapeHtml(q)}</li>`).join('') + '</ul>';
  }
  if (step.recommendations) {
    return '<ul style="margin:0.5rem 0 0 1.25rem;">' + step.recommendations.map(r => `<li>${escapeHtml(r)}</li>`).join('') + '</ul>';
  }
  if (step.draft) {
    return `<div style="background:var(--surface-alt); padding:1rem; border-radius:6px; max-height:300px; overflow-y:auto; white-space:pre-wrap; font-family:monospace; font-size:0.82rem;">${escapeHtml(step.draft)}</div>`;
  }
  return `<pre style="font-size:0.8rem; background:var(--surface-alt); padding:0.75rem; border-radius:6px; overflow-x:auto;">${escapeHtml(JSON.stringify(step, null, 2))}</pre>`;
}

// ─── 4. Prompt Library (§29) ──────────────────────────────────────────────────

async function loadWorkflowsList() {
  const grid = document.getElementById('workflowsGrid');
  if (!grid) return;

  try {
    const res = await fetch('/api/content/workflows', { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json());
    if (res.success && res.workflows) {
      grid.innerHTML = res.workflows.map(wf => `
        <div class="card" style="padding:1.25rem; display:flex; flex-direction:column; justify-content:space-between; height:100%; border:1px solid var(--border);">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0.5rem;">
              <span class="pill badge-primary" style="font-size:0.7rem; text-transform:uppercase;">${escapeHtml(wf.category)}</span>
              <i class="fa-solid fa-bolt" style="color:#F59E0B;"></i>
            </div>
            <h4 style="font-size:1rem; margin-bottom:0.4rem; color:var(--text-dark);">${escapeHtml(wf.name)}</h4>
            <p style="font-size:0.82rem; color:var(--secondary); line-height:1.5;">${escapeHtml(wf.description)}</p>
          </div>
          <button class="btn btn-sm btn-primary" onclick="runWorkflowAction('${escapeHtml(wf.id)}')" style="margin-top:1rem; width:100%; justify-content:center;">
            <i class="fa-solid fa-play"></i> Run Workflow
          </button>
        </div>
      `).join('');
    }
  } catch (err) {
    console.warn('Workflows load warning:', err.message);
  }
}

async function runWorkflowAction(workflowId) {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');

  const resContainer = document.getElementById('workflowResultContainer');
  const resBody = document.getElementById('workflowResultBody');
  const resTitle = document.getElementById('workflowResultTitle');

  if (resContainer) resContainer.style.display = 'block';
  if (resBody) resBody.innerHTML = '<div style="text-align:center; padding:1.5rem;"><i class="fa-solid fa-spinner fa-spin"></i> Executing workflow...</div>';

  try {
    const res = await fetch(`/api/content/workflows/run/${currentAuditId}`, {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ workflowId })
    }).then(r => r.json());

    if (!res.success) {
      if (resBody) resBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(res.reason || 'Workflow error')}</p>`;
      return;
    }

    const wf = res.result || {};
    if (resTitle) resTitle.innerHTML = `<i class="fa-solid fa-square-poll-vertical"></i> ${escapeHtml(wf.workflowName || 'Workflow Results')}`;

    let html = `
      <div class="grid-3 mb-3" style="margin-bottom:1.25rem;">
        <div class="stat-card">
          <div class="stat-title">Pages Inspected</div>
          <div class="stat-value">${wf.evidenceSummary?.totalPagesCrawled || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Target Issues Found</div>
          <div class="stat-value" style="color:var(--high);">${wf.evidenceSummary?.totalIssuesFound || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Execution Mode</div>
          <div class="stat-value" style="font-size:1.1rem; color:var(--low);">Evidence Grounded</div>
        </div>
      </div>
      <h4 style="margin:1rem 0 0.5rem 0;">Key Findings & Metrics:</h4>
      <div style="display:flex; flex-direction:column; gap:0.5rem; margin-bottom:1.5rem;">
        ${(wf.findings || []).map(f => `
          <div style="background:var(--surface-alt); padding:0.6rem 0.8rem; border-radius:6px; display:flex; justify-content:space-between;">
            <span>${escapeHtml(f.metric)}</span>
            <strong>${escapeHtml(String(f.count ?? f.value ?? ''))}</strong>
          </div>
        `).join('')}
      </div>
      <h4 style="margin:1rem 0 0.5rem 0;">Prioritized Action Plan:</h4>
      <div style="display:flex; flex-direction:column; gap:0.6rem;">
        ${(wf.actionPlan || []).map(a => `
          <div style="background:var(--card-bg); border-left:3px solid var(--primary); padding:0.75rem 1rem; border-radius:4px; border:1px solid var(--border);">
            <div style="display:flex; gap:0.5rem; align-items:center; margin-bottom:0.25rem;">
              <span class="pill badge-high" style="font-size:0.7rem;">${escapeHtml(a.priority || 'P1')}</span>
              <strong>${escapeHtml(a.issue || a.action || '')}</strong>
            </div>
            ${a.recommendation ? `<p style="font-size:0.84rem; color:var(--secondary); margin:0;">${escapeHtml(a.recommendation)}</p>` : ''}
          </div>
        `).join('')}
      </div>
    `;

    if (resBody) resBody.innerHTML = html;
  } catch (err) {
    if (resBody) resBody.innerHTML = `<p style="color:var(--critical);">Network Error: ${escapeHtml(err.message)}</p>`;
  }
}

// ─── 5. Content Machine (§17) ─────────────────────────────────────────────────

async function triggerContentBrief() {
  const kw = (document.getElementById('cmKeyword')?.value || '').trim();
  if (!kw) return showToast('Please enter a primary keyword', 'high');

  const secondary = (document.getElementById('cmSecondary')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
  const intent = document.getElementById('cmIntent')?.value || 'informational';

  const outCard = document.getElementById('contentMachineOutput');
  const outBody = document.getElementById('cmOutputBody');
  if (outCard) outCard.style.display = 'block';
  if (outBody) outBody.innerHTML = '<div style="text-align:center; padding:1.5rem;"><i class="fa-solid fa-spinner fa-spin"></i> Generating SEO Content Brief...</div>';

  try {
    const res = await fetch('/api/content/machine/brief', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ primaryKeyword: kw, secondaryKeywords: secondary, intent, auditId: currentAuditId })
    }).then(r => r.json());

    if (!res.success) {
      if (outBody) outBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(res.reason || res.error || 'Failed to generate brief')}</p>`;
      return;
    }

    const b = res.brief || {};
    let html = `
      <div style="margin-bottom:1rem;">
        <h4>${escapeHtml(b.title || 'Recommended Content Brief')}</h4>
        <p style="color:var(--secondary); font-size:0.85rem;"><strong>Meta Description:</strong> ${escapeHtml(b.metaDescription || '')}</p>
        <p style="color:var(--secondary); font-size:0.85rem;"><strong>Target H1:</strong> ${escapeHtml(b.h1 || '')}</p>
        <p style="color:var(--secondary); font-size:0.85rem;"><strong>Target Word Count:</strong> ${escapeHtml(String(b.wordCountTarget || '1500-2200 words'))}</p>
      </div>
      <h5 style="margin-bottom:0.5rem;">Recommended Outline:</h5>
      <ul style="margin-left:1.25rem; font-size:0.88rem; line-height:1.6;">
        ${(b.outline || []).map(o => `<li><strong>${escapeHtml(o.level)}:</strong> ${escapeHtml(o.text)} <span style="color:var(--secondary); font-size:0.78rem;">(${escapeHtml(o.purpose || '')})</span></li>`).join('')}
      </ul>
      <h5 style="margin:1rem 0 0.5rem 0;">Key Entities & Topical Coverage:</h5>
      <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
        ${(b.entities || []).map(e => `<span class="pill badge-primary" style="font-size:0.75rem;">${escapeHtml(e)}</span>`).join('')}
      </div>
    `;
    if (outBody) outBody.innerHTML = html;
  } catch (err) {
    if (outBody) outBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(err.message)}</p>`;
  }
}

async function triggerContentDraft() {
  const kw = (document.getElementById('cmKeyword')?.value || '').trim();
  if (!kw) return showToast('Please enter a primary keyword first', 'high');

  const outCard = document.getElementById('contentMachineOutput');
  const outBody = document.getElementById('cmOutputBody');
  if (outCard) outCard.style.display = 'block';
  if (outBody) outBody.innerHTML = '<div style="text-align:center; padding:1.5rem;"><i class="fa-solid fa-spinner fa-spin"></i> Generating Full Content Draft (Human-in-the-Loop)...</div>';

  try {
    const brief = { primaryKeyword: kw, title: `${kw}: Strategic Blueprint`, h1: `The Complete Guide to ${kw}`, outline: [{ level: 'H2', text: 'Introduction' }, { level: 'H2', text: 'Key Implementation Steps' }, { level: 'H2', text: 'Best Practices' }] };
    const res = await fetch('/api/content/machine/draft', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ brief, auditId: currentAuditId })
    }).then(r => r.json());

    if (!res.success) {
      if (outBody) outBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(res.reason || res.error || 'Draft generation failed')}</p>`;
      return;
    }

    if (outBody) {
      outBody.innerHTML = `
        <div class="ai-box" style="margin-bottom:1rem; border-left:4px solid var(--primary);">
          <strong><i class="fa-solid fa-user-pen"></i> Editorial Notice:</strong>
          <span style="font-size:0.85rem; color:var(--secondary);"> This content was synthesized as a DRAFT. Factual claims require human editorial review prior to publication.</span>
        </div>
        <div style="background:var(--surface-alt); padding:1.25rem; border-radius:6px; max-height:400px; overflow-y:auto; font-size:0.88rem; line-height:1.7; white-space:pre-wrap;">${escapeHtml(res.draft || 'No draft content returned')}</div>
      `;
    }
  } catch (err) {
    if (outBody) outBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(err.message)}</p>`;
  }
}

async function triggerSEOQualityCheck() {
  const kw = (document.getElementById('cmKeyword')?.value || '').trim();
  if (!kw) return showToast('Please enter a target keyword to check quality against', 'high');

  const outCard = document.getElementById('contentMachineOutput');
  const outBody = document.getElementById('cmOutputBody');
  if (outCard) outCard.style.display = 'block';
  if (outBody) outBody.innerHTML = '<div style="text-align:center; padding:1.5rem;"><i class="fa-solid fa-spinner fa-spin"></i> Running SEO Quality Verification...</div>';

  try {
    const sampleText = (outBody.innerText || '').slice(0, 500) || `${kw} is a critical component of modern digital operations.`;
    const res = await fetch('/api/content/machine/quality-check', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content: sampleText, keyword: kw, auditId: currentAuditId })
    }).then(r => r.json());

    if (!res.success) {
      if (outBody) outBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(res.reason || 'Quality check failed')}</p>`;
      return;
    }

    if (outBody) {
      outBody.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
          <h4>SEO Quality Verification Score</h4>
          <span style="font-size:1.5rem; font-weight:800; color:var(--low);">${res.score || 85}/100</span>
        </div>
        <h5>Passed Checks:</h5>
        <ul style="color:var(--low); font-size:0.85rem; margin-left:1.25rem;">
          ${(res.passedChecks || ['Keyword in Title', 'Clear intent match']).map(c => `<li><i class="fa-solid fa-check"></i> ${escapeHtml(c)}</li>`).join('')}
        </ul>
        <h5 style="margin-top:1rem;">Warnings / Needs Review:</h5>
        <ul style="color:var(--high); font-size:0.85rem; margin-left:1.25rem;">
          ${(res.issues || ['Verify all statistical claims against primary source']).map(i => `<li><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(i)}</li>`).join('')}
        </ul>
      `;
    }
  } catch (err) {
    if (outBody) outBody.innerHTML = `<p style="color:var(--critical);">${escapeHtml(err.message)}</p>`;
  }
}

// ─── 6. Content Refresh (§16) ─────────────────────────────────────────────────

async function triggerContentRefresh() {
  const pageId = document.getElementById('refreshPageSelect')?.value;
  if (!pageId) return showToast('Please select a crawled page to refresh', 'high');

  const targetKeyword = (document.getElementById('refreshKeywordInput')?.value || '').trim();

  const card = document.getElementById('refreshResultContainer');
  const body = document.getElementById('refreshResultBody');
  if (card) card.style.display = 'block';
  if (body) body.innerHTML = '<div style="text-align:center; padding:1.5rem;"><i class="fa-solid fa-spinner fa-spin"></i> Analyzing content freshness and decay...</div>';

  try {
    const res = await fetch('/api/content/refresh', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ pageId, targetKeyword })
    }).then(r => r.json());

    if (!res.success) {
      if (body) body.innerHTML = `<p style="color:var(--critical);">${escapeHtml(res.reason || res.error || 'Refresh analysis error')}</p>`;
      return;
    }

    const actions = res.actions || [];
    let html = `
      <div class="grid-4 mb-3" style="margin-bottom:1.25rem;">
        <div class="stat-card">
          <div class="stat-title">Target Page</div>
          <div class="stat-value" style="font-size:0.95rem; word-break:break-all;">${escapeHtml(res.url || '')}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Current Words</div>
          <div class="stat-value">${res.currentWordCount || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Search Intent</div>
          <div class="stat-value" style="color:#38BDF8; font-size:1.1rem;">${escapeHtml((res.classifiedIntent || 'general').toUpperCase())}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Action Items</div>
          <div class="stat-value" style="color:var(--low);">${actions.length}</div>
        </div>
      </div>
      <h4 style="margin:1rem 0 0.5rem 0;">KEEP / UPDATE / EXPAND / REMOVE Recommendations:</h4>
      <div style="display:flex; flex-direction:column; gap:0.6rem;">
        ${actions.map(a => `
          <div style="background:var(--surface-alt); padding:0.75rem 1rem; border-radius:6px; border-left:3px solid ${a.action === 'KEEP' ? 'var(--low)' : a.action === 'UPDATE' ? 'var(--primary)' : a.action === 'EXPAND' ? '#F59E0B' : 'var(--critical)'};">
            <div style="display:flex; gap:0.5rem; align-items:center; margin-bottom:0.25rem;">
              <span class="pill ${a.action === 'KEEP' ? 'badge-low' : a.action === 'UPDATE' ? 'badge-primary' : a.action === 'EXPAND' ? 'badge-high' : 'badge-critical'}" style="font-size:0.72rem;">${escapeHtml(a.action)}</span>
              <strong>${escapeHtml(a.section || 'General Content')}</strong>
            </div>
            <p style="margin:0; font-size:0.85rem; color:var(--text);">${escapeHtml(a.recommendation || a.reason || '')}</p>
          </div>
        `).join('')}
      </div>
    `;
    if (body) body.innerHTML = html;
  } catch (err) {
    if (body) body.innerHTML = `<p style="color:var(--critical);">${escapeHtml(err.message)}</p>`;
  }
}

// ─── 7. Search Intent Explorer (§8) ──────────────────────────────────────────

async function loadIntentView() {
  if (!currentAuditId) return;

  try {
    const pages = allPagesCache || [];
    let info = 0, comm = 0, trans = 0, nav = 0;

    pages.forEach(p => {
      const it = (p.intent || p.page_type || '').toLowerCase();
      if (it.includes('info') || it.includes('blog') || it.includes('guide')) info++;
      else if (it.includes('comm') || it.includes('service') || it.includes('pricing')) comm++;
      else if (it.includes('trans') || it.includes('product') || it.includes('cart')) trans++;
      else nav++;
    });

    const infoEl = document.getElementById('intentStatInfo');
    const commEl = document.getElementById('intentStatComm');
    const transEl = document.getElementById('intentStatTrans');
    const navEl = document.getElementById('intentStatNav');

    if (infoEl) infoEl.textContent = info;
    if (commEl) commEl.textContent = comm;
    if (transEl) transEl.textContent = trans;
    if (navEl) navEl.textContent = nav;

    const tbody = document.getElementById('intentTableBody');
    if (tbody) {
      if (pages.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--secondary); padding:2rem;">No pages discovered.</td></tr>';
      } else {
        tbody.innerHTML = pages.map(p => `
          <tr>
            <td style="max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(p.url)}">
              <strong>${escapeHtml(p.url)}</strong>
            </td>
            <td><span class="pill badge-primary">${escapeHtml((p.intent || p.page_type || 'informational').toUpperCase())}</span></td>
            <td>${p.intent ? '<span style="color:var(--low);">High (Rule Engine)</span>' : '<span style="color:var(--secondary);">Heuristic</span>'}</td>
            <td>${escapeHtml(p.page_type || 'standard')}</td>
            <td>${p.word_count ? p.word_count + ' words' : 'Crawl signals'}</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    console.warn('Intent view load error:', err.message);
  }
}

async function triggerClassifyAllIntents() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  showToast('Classifying search intent across all crawled pages...', 'info');

  try {
    const res = await fetch(`/api/content/intent/classify/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());

    if (res.success) {
      showToast(`Classified ${res.classifiedCount || 0} pages!`, 'low');
      if (typeof loadPages === 'function') await loadPages();
      loadIntentView();
    } else {
      showToast(res.error || 'Intent classification error', 'high');
    }
  } catch (err) {
    showToast(err.message, 'critical');
  }
}

// ─── 8. Backlinks View ────────────────────────────────────────────────────────

async function loadBacklinksView() {
  const title = document.getElementById('backlinksDomainTitle');
  if (title) title.textContent = currentAuditData?.audit?.domain || 'No audit selected';

  if (!currentAuditId) return;

  try {
    const res = await fetch(`/api/content/backlinks/${currentAuditId}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());

    const totalEl = document.getElementById('blTotalStat');
    const refEl = document.getElementById('blRefDomainsStat');
    const daEl = document.getElementById('blDaStat');
    const provEl = document.getElementById('blProviderStat');
    const emptyBox = document.getElementById('backlinksEmptyState');
    const listCard = document.getElementById('backlinksListCard');

    if (res.success && res.available && res.backlinks) {
      const b = res.backlinks;
      if (totalEl) totalEl.textContent = (b.total_backlinks || 0).toLocaleString();
      if (refEl) refEl.textContent = (b.referring_domains || 0).toLocaleString();
      if (daEl) daEl.textContent = b.domain_authority || '--';
      if (provEl) provEl.textContent = b.provider || 'Active Provider';
      if (emptyBox) emptyBox.style.display = 'none';
      if (listCard) listCard.style.display = 'block';
    } else {
      if (totalEl) totalEl.textContent = 'Not Available';
      if (refEl) refEl.textContent = 'Not Available';
      if (daEl) daEl.textContent = 'Not Available';
      if (provEl) provEl.textContent = 'Provider Unconfigured';
      if (emptyBox) emptyBox.style.display = 'block';
      if (listCard) listCard.style.display = 'none';
    }
  } catch (err) {
    console.warn('Backlinks load error:', err.message);
  }
}

async function triggerLiveBacklinkAnalysis() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  showToast('Contacting backlink provider...', 'info');

  try {
    const res = await fetch(`/api/content/backlinks/analyze/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());

    if (res.success && res.available) {
      showToast('Live backlink profile updated!', 'low');
      loadBacklinksView();
    } else {
      showToast(res.reason || 'Backlink provider not configured in Settings.', 'info');
    }
  } catch (err) {
    showToast(err.message, 'critical');
  }
}

function openBacklinkGapModal() {
  const card = document.getElementById('backlinkGapCard');
  if (card) card.style.display = 'block';
}

async function runBacklinkGapAnalysis() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  const rawComps = (document.getElementById('gapCompetitorsInput')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
  if (rawComps.length === 0) return showToast('Please enter at least one competitor domain', 'high');

  const resBox = document.getElementById('backlinkGapResults');
  if (resBox) resBox.innerHTML = '<div style="text-align:center; padding:1rem;"><i class="fa-solid fa-spinner fa-spin"></i> Comparing link profiles...</div>';

  try {
    const res = await fetch(`/api/content/backlinks/gap/${currentAuditId}`, {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ competitorDomains: rawComps })
    }).then(r => r.json());

    if (res.success && resBox) {
      resBox.innerHTML = `
        <div style="background:var(--surface-alt); padding:1rem; border-radius:6px; margin-top:0.75rem;">
          <h4 style="margin-bottom:0.5rem;">Link Authority Gap Findings:</h4>
          <p style="font-size:0.85rem; color:var(--text); line-height:1.6;">${escapeHtml(res.analysis || res.gapFindings || 'Competitor gap matrix compiled.')}</p>
        </div>
      `;
    } else if (resBox) {
      resBox.innerHTML = `<p style="color:var(--secondary); font-size:0.85rem;">${escapeHtml(res.reason || 'Backlink provider not configured.')}</p>`;
    }
  } catch (err) {
    if (resBox) resBox.innerHTML = `<p style="color:var(--critical);">${escapeHtml(err.message)}</p>`;
  }
}

// ─── 9. Core Web Vitals & External Links in Site Health ───────────────────────

async function loadPageSpeedHealthTab(container, audit) {
  container.innerHTML = '<div style="text-align:center; padding:2rem;"><i class="fa-solid fa-spinner fa-spin"></i> Loading Core Web Vitals & PageSpeed data...</div>';

  try {
    const res = await fetch(`/api/content/pagespeed/${currentAuditId}`, { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json());
    const data = res.data;

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; flex-wrap:wrap; gap:1rem;">
        <div>
          <h3 style="margin:0;"><i class="fa-solid fa-gauge-high" style="color:var(--primary);"></i> Core Web Vitals (LCP, CLS, INP, FCP)</h3>
          <span style="font-size:0.82rem; color:var(--secondary);">Source: ${data ? 'Google PageSpeed Insights API' : 'Crawl Response Time (Live API key optional in Settings)'}</span>
        </div>
        <button class="btn btn-primary btn-sm" onclick="triggerPageSpeedAnalysis()">
          <i class="fa-solid fa-rotate"></i> Run PageSpeed Check
        </button>
      </div>

      <div class="grid-3 mb-4" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">TTFB (Time to First Byte)</div>
          <div class="stat-value" style="color:${(data?.ttfb || 200) < 800 ? 'var(--low)' : 'var(--critical)'};">${data?.ttfb || Math.round(audit.avg_response_time || 150)} ms</div>
          <div class="stat-sub">${(data?.ttfb || 200) < 800 ? 'Good server responsiveness' : 'Slow server response time'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">LCP (Largest Contentful Paint)</div>
          <div class="stat-value" style="color:#38BDF8;">${data?.lcp ? data.lcp + ' ms' : '<span style="font-size:0.95rem; color:var(--secondary);">Requires API Key</span>'}</div>
          <div class="stat-sub">${data?.lcp ? (data.lcp < 2500 ? 'Good (Under 2.5s)' : 'Needs Work') : 'Configure PSI in Settings'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">CLS (Cumulative Layout Shift)</div>
          <div class="stat-value" style="color:var(--low);">${data?.cls !== undefined && data?.cls !== null ? data.cls : '<span style="font-size:0.95rem; color:var(--secondary);">Requires API Key</span>'}</div>
          <div class="stat-sub">${data?.cls !== undefined ? (data.cls < 0.1 ? 'Good (Under 0.1)' : 'Needs Work') : 'Configure PSI in Settings'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">INP (Interaction to Next Paint)</div>
          <div class="stat-value">${data?.inp ? data.inp + ' ms' : '<span style="font-size:0.95rem; color:var(--secondary);">Requires API Key</span>'}</div>
          <div class="stat-sub">Responsiveness metric</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">FCP (First Contentful Paint)</div>
          <div class="stat-value">${data?.fcp ? data.fcp + ' ms' : '<span style="font-size:0.95rem; color:var(--secondary);">Requires API Key</span>'}</div>
          <div class="stat-sub">Visual perception</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Speed Index</div>
          <div class="stat-value">${data?.speed_index ? data.speed_index + ' ms' : '<span style="font-size:0.95rem; color:var(--secondary);">Requires API Key</span>'}</div>
          <div class="stat-sub">Visual completeness</div>
        </div>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<p style="color:var(--critical); padding:1rem;">Failed to load PageSpeed data: ${escapeHtml(err.message)}</p>`;
  }
}

async function triggerPageSpeedAnalysis() {
  if (!currentAuditId) return showToast('Please select or run an audit first.', 'high');
  showToast('Calling Google PageSpeed Insights API...', 'info');

  try {
    const res = await fetch(`/api/content/pagespeed/analyze/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());

    if (res.success && res.available) {
      showToast('PageSpeed data refreshed!', 'low');
      switchHealthTab('pagespeed');
    } else {
      showToast(res.reason || 'PageSpeed API key not configured in Settings.', 'info');
    }
  } catch (err) {
    showToast(err.message, 'critical');
  }
}

async function loadExternalLinksHealthTab(container, audit) {
  container.innerHTML = '<div style="text-align:center; padding:2rem;"><i class="fa-solid fa-spinner fa-spin"></i> Inspecting external links and duplicate content...</div>';

  try {
    const res = await fetch(`/api/content/external-links/${currentAuditId}`, { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json());
    const nearDupIssues = (allIssuesCache || []).filter(i => (i.issue_code || '').includes('NEAR_DUPLICATE'));
    const exactDupIssues = (allIssuesCache || []).filter(i => (i.issue_code || '').includes('DUPLICATE_CONTENT_EXACT'));

    container.innerHTML = `
      <div class="grid-3 mb-4" style="margin-bottom:1.5rem;">
        <div class="stat-card">
          <div class="stat-title">External Outbound Links</div>
          <div class="stat-value">${res.totalExternalLinks || 0}</div>
          <div class="stat-sub">${res.domainsDiscovered || 0} external domains cited</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Broken External Links</div>
          <div class="stat-value" style="color:${(res.brokenCount || 0) === 0 ? 'var(--low)' : 'var(--critical)'};">${res.brokenCount || 0}</div>
          <div class="stat-sub">${(res.brokenCount || 0) === 0 ? 'Zero dead citations' : '404/timeout links found'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-title">Near-Duplicate Pairs</div>
          <div class="stat-value" style="color:${nearDupIssues.length === 0 ? 'var(--low)' : 'var(--high)'};">${nearDupIssues.length}</div>
          <div class="stat-sub">${exactDupIssues.length} exact duplicates</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:1rem;">
        <h4 style="margin-bottom:0.75rem;"><i class="fa-solid fa-arrow-up-right-from-square"></i> External Link Inventory (Sample)</h4>
        <div style="max-height:260px; overflow-y:auto;">
          <table class="table" style="font-size:0.84rem;">
            <thead>
              <tr><th>Target URL</th><th>Anchor Text</th><th>Rel</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${(res.links || []).slice(0, 50).map(l => `
                <tr>
                  <td style="max-width:300px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(l.target_url)}</td>
                  <td>${escapeHtml(l.anchor_text || '(no text)')}</td>
                  <td><span class="pill badge-info">${escapeHtml(l.rel || 'dofollow')}</span></td>
                  <td><span class="pill ${l.status_code >= 400 ? 'badge-critical' : 'badge-low'}">${l.status_code || '200 OK'}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="4" style="text-align:center; color:var(--secondary); padding:1rem;">No external links discovered.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<p style="color:var(--critical); padding:1rem;">Error loading external links: ${escapeHtml(err.message)}</p>`;
  }
}

// ─── 10. Provider Settings Form Submission ────────────────────────────────────

async function handleSaveProviderSettings(e) {
  if (e) e.preventDefault();
  const psKey = document.getElementById('settingPageSpeedApiKey')?.value?.trim();
  const serpProv = document.getElementById('settingSerpProvider')?.value;
  const serpKey = document.getElementById('settingSerpApiKey')?.value?.trim();
  const kwProv = document.getElementById('settingKeywordProvider')?.value;
  const blProv = document.getElementById('settingBacklinkProvider')?.value;
  const ndThresh = document.getElementById('settingNearDupThreshold')?.value?.trim();

  const settingsPayload = {};
  if (psKey) settingsPayload['pagespeed_api_key'] = psKey;
  if (serpProv) settingsPayload['serp_provider'] = serpProv;
  if (serpKey) settingsPayload['serp_api_key'] = serpKey;
  if (kwProv) settingsPayload['keyword_provider'] = kwProv;
  if (blProv) settingsPayload['backlink_provider'] = blProv;
  if (ndThresh) settingsPayload['near_duplicate_threshold'] = ndThresh;

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(settingsPayload)
    }).then(r => r.json());

    if (res.success || res.status === 'ok') {
      showToast('Third-party SEO provider configuration saved!', 'low');
    } else {
      showToast(res.error || 'Failed to save settings', 'high');
    }
  } catch (err) {
    showToast(err.message, 'critical');
  }
}

// ─── 11. Automation Engine (n8n-Style) View & Controller ─────────────────────

async function loadAutomationView() {
  const grid = document.getElementById('automationWorkflowsGrid');
  const countBadge = document.getElementById('automationExecCountBadge');
  const n8nBadge = document.getElementById('n8nConnectionBadge');
  const n8nPills = document.getElementById('n8nWorkflowsPills');
  const n8nClientInfo = document.getElementById('n8nClientInfo');
  const n8nClientMode = document.getElementById('n8nClientMode');

  if (grid) grid.innerHTML = '<div style="grid-column: span 2; text-align: center; color: var(--secondary); padding: 2rem;"><i class="fa-solid fa-spinner fa-spin"></i> Loading automation workflows...</div>';

  try {
    const [wfRes, execRes, n8nRes] = await Promise.all([
      fetch('/api/automation/workflows', { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json()).catch(() => ({})),
      fetch('/api/automation/executions', { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json()).catch(() => ({})),
      fetch('/api/automation/n8n/status', { headers: getAuthHeaders(), credentials: 'include' }).then(r => r.json()).catch(() => ({}))
    ]);

    // Render n8n status
    if (n8nBadge && n8nRes) {
      if (n8nRes.connected) {
        n8nBadge.innerHTML = '<span class="pill badge-low"><i class="fa-solid fa-circle-check"></i> n8n Connected</span>';
      } else if (n8nRes.status === 'WEBHOOK_CONFIGURED') {
        n8nBadge.innerHTML = '<span class="pill badge-info"><i class="fa-solid fa-bolt"></i> n8n Webhook Ready</span>';
      } else {
        n8nBadge.innerHTML = '<span class="pill badge-secondary"><i class="fa-solid fa-file-code"></i> Antigravity Atom File Mode</span>';
      }
      if (n8nClientInfo && n8nRes.client) n8nClientInfo.textContent = n8nRes.client;
      if (n8nClientMode && n8nRes.mode) n8nClientMode.textContent = n8nRes.mode;

      if (n8nPills && Array.isArray(n8nRes.workflows)) {
        n8nPills.innerHTML = n8nRes.workflows.map(w => `
          <span class="pill ${w.active ? 'badge-low' : 'badge-secondary'}" style="font-size: 0.74rem; display: inline-flex; align-items: center; gap: 0.35rem;" title="${escapeHtml(w.filename)}">
            <i class="fa-solid ${w.active ? 'fa-play' : 'fa-pause'}"></i> ${escapeHtml(w.name)} (${w.nodeCount} nodes)
          </span>
        `).join('');
      }
    }

    if (wfRes.success && wfRes.workflows) {
      renderAutomationWorkflows(wfRes.workflows);
    }

    if (execRes.success && execRes.executions) {
      if (countBadge) countBadge.textContent = `${execRes.executions.length} Executions`;
      renderAutomationExecutions(execRes.executions);
    }
  } catch (err) {
    if (grid) grid.innerHTML = `<div style="grid-column: span 2; color: var(--critical); padding: 1rem;">Failed to load automations: ${escapeHtml(err.message)}</div>`;
  }
}

function renderAutomationWorkflows(workflows) {
  const grid = document.getElementById('automationWorkflowsGrid');
  if (!grid) return;

  if (!workflows || workflows.length === 0) {
    grid.innerHTML = '<div style="grid-column: span 2; text-align: center; color: var(--secondary); padding: 2rem;">No automation pipelines configured.</div>';
    return;
  }

  grid.innerHTML = workflows.map(wf => {
    const triggerBadge = wf.trigger_type.includes('schedule')
      ? '<span class="pill badge-info"><i class="fa-solid fa-clock"></i> Scheduled Cron</span>'
      : wf.trigger_type.includes('event')
      ? '<span class="pill badge-high"><i class="fa-solid fa-bolt"></i> Event Trigger</span>'
      : '<span class="pill badge-low"><i class="fa-solid fa-hand"></i> Manual Run</span>';

    const nodesList = (wf.nodes || []).map(n => `
      <span style="background: var(--bg); border: 1px solid var(--border); padding: 0.25rem 0.5rem; border-radius: 6px; font-size: 0.74rem; display: inline-flex; align-items: center; gap: 0.35rem;">
        <i class="fa-solid fa-cube" style="color: var(--primary);"></i> ${escapeHtml(n.name || n.action || n.type)}
      </span>
    `).join(' <i class="fa-solid fa-arrow-right" style="color: var(--secondary); font-size: 0.65rem;"></i> ');

    return `
      <div class="card" style="display: flex; flex-direction: column; justify-content: space-between; border-top: 4px solid var(--primary);">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem;">
            <h4 style="font-size: 1.05rem; font-weight: 700; margin: 0;">${escapeHtml(wf.name)}</h4>
            ${triggerBadge}
          </div>
          <p style="color: var(--secondary); font-size: 0.84rem; line-height: 1.45; margin-bottom: 1rem;">
            ${escapeHtml(wf.description || 'No description.')}
          </p>
          <div style="margin-bottom: 1.25rem;">
            <label style="font-size: 0.72rem; font-weight: 700; color: var(--secondary); text-transform: uppercase; letter-spacing: 0.5px; display: block; margin-bottom: 0.4rem;">Execution Pipeline Nodes</label>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem;">
              ${nodesList || '<span style="color:var(--secondary); font-size:0.75rem;">No nodes</span>'}
            </div>
          </div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 0.75rem; border-top: 1px solid var(--border);">
          <span class="pill ${wf.status === 'active' ? 'badge-low' : 'badge-secondary'}" style="text-transform: capitalize;">
            <i class="fa-solid fa-circle-dot"></i> ${escapeHtml(wf.status)}
          </span>
          <button class="btn btn-sm btn-primary" onclick="runAutomationWorkflow('${wf.id}', this)">
            <i class="fa-solid fa-play"></i> Run Pipeline Now
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderAutomationExecutions(executions) {
  const tbody = document.getElementById('automationExecutionsTableBody');
  if (!tbody) return;

  if (!executions || executions.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--secondary); padding: 1.5rem;">No executions recorded yet. Click "Run Pipeline Now" to execute an automation.</td></tr>';
    return;
  }

  tbody.innerHTML = executions.map(ex => {
    const statusBadge = ex.status === 'completed'
      ? '<span class="pill badge-low"><i class="fa-solid fa-check"></i> Completed</span>'
      : ex.status === 'running'
      ? '<span class="pill badge-info"><i class="fa-solid fa-spinner fa-spin"></i> Running</span>'
      : '<span class="pill badge-critical"><i class="fa-solid fa-triangle-exclamation"></i> Failed</span>';

    const dur = ex.duration_ms ? `${ex.duration_ms}ms` : '—';
    const started = ex.started_at ? new Date(ex.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

    return `
      <tr>
        <td style="font-family: monospace; font-size: 0.78rem;">${escapeHtml(ex.id)}</td>
        <td><strong>${escapeHtml(ex.workflow_id)}</strong></td>
        <td>${statusBadge}</td>
        <td style="font-size: 0.82rem; color: var(--secondary);">${started}</td>
        <td style="font-size: 0.82rem;">${dur}</td>
        <td style="max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.82rem; color: var(--secondary);">
          ${escapeHtml(ex.summary || 'Executing pipeline nodes...')}
        </td>
        <td>
          <button class="btn btn-xs btn-outline-secondary" onclick="viewWorkflowExecutionLogs('${ex.id}')">
            <i class="fa-solid fa-list-ul"></i> View Trace
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

async function runAutomationWorkflow(workflowId, btn) {
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Executing...';
    btn.disabled = true;
  }

  try {
    showToast('Executing automation pipeline...', 'info');
    const res = await fetch(`/api/automation/workflows/${workflowId}/run`, {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ auditId: currentAuditId })
    }).then(r => r.json());

    if (res.success && res.execution) {
      showToast(`Automation finished: ${res.execution.status}`, res.execution.status === 'completed' ? 'low' : 'critical');
      loadAutomationView();
    } else {
      showToast(res.error || 'Execution failed', 'critical');
    }
  } catch (err) {
    showToast(err.message, 'critical');
  } finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}

async function viewWorkflowExecutionLogs(executionId) {
  const modal = document.getElementById('workflowLogsModal');
  const container = document.getElementById('workflowLogsContainer');
  const subtitle = document.getElementById('workflowLogsSubtitle');
  if (!modal || !container) return;

  container.innerHTML = '<div style="text-align: center; color: var(--secondary); padding: 2rem;"><i class="fa-solid fa-spinner fa-spin"></i> Loading step traces...</div>';
  modal.classList.add('show');

  try {
    const res = await fetch(`/api/automation/executions/${executionId}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    }).then(r => r.json());

    if (res.success && res.execution) {
      const ex = res.execution;
      if (subtitle) subtitle.textContent = `Pipeline: ${ex.workflow_id} • Status: ${ex.status} • Duration: ${ex.duration_ms || 0}ms`;

      const logs = ex.logs || [];
      if (logs.length === 0) {
        container.innerHTML = '<div style="color: var(--secondary); text-align: center; padding: 1.5rem;">No step traces recorded for this execution.</div>';
        return;
      }

      container.innerHTML = logs.map((l, idx) => `
        <div style="background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 0.75rem 1rem; margin-bottom: 0.5rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
            <span style="font-weight: 700; font-size: 0.88rem; display: flex; align-items: center; gap: 0.4rem;">
              <span style="background: var(--primary); color: #fff; width: 20px; height: 20px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.7rem;">${idx + 1}</span>
              ${escapeHtml(l.node_name || l.node_id)}
            </span>
            <span class="pill ${l.status === 'success' ? 'badge-low' : l.status === 'failed' ? 'badge-critical' : 'badge-info'}" style="font-size: 0.7rem;">
              ${escapeHtml(l.status)}
            </span>
          </div>
          <pre style="margin: 0; font-size: 0.75rem; background: var(--surface); padding: 0.5rem; border-radius: 4px; overflow-x: auto; color: var(--text);">${escapeHtml(l.output || '')}</pre>
        </div>
      `).join('');
    } else {
      container.innerHTML = `<div style="color: var(--critical); padding: 1rem;">${escapeHtml(res.error || 'Execution not found')}</div>`;
    }
  } catch (err) {
    container.innerHTML = `<div style="color: var(--critical); padding: 1rem;">Failed to load trace: ${escapeHtml(err.message)}</div>`;
  }
}

function closeWorkflowLogsModal() {
  const modal = document.getElementById('workflowLogsModal');
  if (modal) modal.classList.remove('show');
}

// ─── Global Exports for All New Features ─────────────────────────────────────
window.loadKeywordsAndSerpView = loadKeywordsAndSerpView;
window.triggerKeywordResearch = triggerKeywordResearch;
window.triggerKeywordMapping = triggerKeywordMapping;
window.triggerSERPAnalysis = triggerSERPAnalysis;
window.switchStudioTab = switchStudioTab;
window.loadContentStudioView = loadContentStudioView;
window.triggerSEOChain = triggerSEOChain;
window.loadWorkflowsList = loadWorkflowsList;
window.runWorkflowAction = runWorkflowAction;
window.triggerContentBrief = triggerContentBrief;
window.triggerContentDraft = triggerContentDraft;
window.triggerSEOQualityCheck = triggerSEOQualityCheck;
window.triggerContentRefresh = triggerContentRefresh;
window.triggerClassifyAllIntents = triggerClassifyAllIntents;
window.loadIntentView = loadIntentView;
window.loadBacklinksView = loadBacklinksView;
window.triggerLiveBacklinkAnalysis = triggerLiveBacklinkAnalysis;
window.openBacklinkGapModal = openBacklinkGapModal;
window.runBacklinkGapAnalysis = runBacklinkGapAnalysis;
window.loadPageSpeedHealthTab = loadPageSpeedHealthTab;
window.triggerPageSpeedAnalysis = triggerPageSpeedAnalysis;
window.loadExternalLinksHealthTab = loadExternalLinksHealthTab;
window.handleSaveProviderSettings = handleSaveProviderSettings;
window.loadAutomationView = loadAutomationView;
window.renderAutomationWorkflows = renderAutomationWorkflows;
window.renderAutomationExecutions = renderAutomationExecutions;
window.runAutomationWorkflow = runAutomationWorkflow;
window.viewWorkflowExecutionLogs = viewWorkflowExecutionLogs;
window.closeWorkflowLogsModal = closeWorkflowLogsModal;

// ─── Phase F: Website Intelligence & Traffic Analytics Hub ──────────────────
let wiCurrentTab = 'overview';
let wiTrafficTrendChart = null;
let wiCurrentTrendMetric = 'sessions';

function switchWiTab(tabKey) {
  wiCurrentTab = tabKey;
  const tabs = ['overview', 'traffic', 'search', 'correlation', 'behavior', 'conversions', 'ai', 'connections'];
  tabs.forEach(t => {
    const pane = document.getElementById(`wi-pane-${t}`);
    const btn = document.getElementById(`tabBtn-wi-${t}`);
    if (pane) pane.style.display = (t === tabKey) ? 'block' : 'none';
    if (btn) {
      if (t === tabKey) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });

  if (tabKey === 'correlation') loadWiCorrelationData();
  if (tabKey === 'traffic') loadWiTrafficData();
  if (tabKey === 'search') loadWiSearchData();
  if (tabKey === 'behavior') loadWiBehaviorData();
  if (tabKey === 'conversions') loadWiConversionData();
  if (tabKey === 'ai') loadWiAiData();
}
window.switchWiTab = switchWiTab;

function onWiDateRangeChanged() {
  loadWebsiteIntelligenceView();
}
window.onWiDateRangeChanged = onWiDateRangeChanged;

async function syncWebsiteAnalytics() {
  if (!currentAuditId) return;
  const btn = document.getElementById('btnSyncAnalytics');
  if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Syncing...</span>';
  try {
    const res = await fetch(`/api/analytics/sync/${currentAuditId}`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (data.success) {
      if (window.Swal) Swal.fire({ icon: 'success', title: 'Analytics Synced', text: 'Live provider metrics synchronized successfully.', timer: 2000, showConfirmButton: false });
      loadWebsiteIntelligenceView();
    } else {
      if (window.Swal) Swal.fire({ icon: 'info', title: 'Sync Status', text: data.message || 'No active provider credentials configured.' });
    }
  } catch (err) {
    console.warn('Analytics sync error:', err.message);
  } finally {
    if (btn) btn.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i> <span>Sync Analytics</span>';
  }
}
window.syncWebsiteAnalytics = syncWebsiteAnalytics;

async function saveProviderConnection(provider) {
  if (!currentAuditId) return;
  let propertyId = '';
  if (provider === 'ga4') propertyId = (document.getElementById('connInputGa4Property')?.value || '').trim();
  else if (provider === 'gsc') propertyId = (document.getElementById('connInputGscProperty')?.value || '').trim();
  else if (provider === 'clarity') propertyId = (document.getElementById('connInputClarityProperty')?.value || '').trim();

  if (!propertyId) {
    if (window.Swal) Swal.fire({ icon: 'warning', title: 'Property ID Required', text: 'Please enter a valid property or project identifier.' });
    return;
  }

  try {
    const res = await fetch('/api/analytics/connections', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auditId: currentAuditId,
        websiteDomain: currentAuditData?.domain || '',
        provider,
        propertyId,
        propertyName: propertyId
      })
    });
    const data = await res.json();
    if (data.success) {
      if (window.Swal) Swal.fire({ icon: 'success', title: 'Connection Saved', text: `${provider.toUpperCase()} property registered.`, timer: 1800, showConfirmButton: false });
      loadWebsiteIntelligenceView();
    } else {
      if (window.Swal) Swal.fire({ icon: 'error', title: 'Error', text: data.error || 'Failed to save connection' });
    }
  } catch (err) {
    console.error('Error saving connection:', err);
  }
}
window.saveProviderConnection = saveProviderConnection;

async function loadWebsiteIntelligenceView() {
  if (!currentAuditData) return;
  const a = currentAuditData;
  const dateRange = document.getElementById('wiDateRangeSelect')?.value || 'last_30_days';

  document.getElementById('hubDomainDisplay').textContent = a.domain || a.url;
  document.getElementById('hubGlobalScore').textContent = (a.overall_score || 0) + '/100';

  // Set Technical & Content Overview
  document.getElementById('hubTechScore').textContent = a.technical_score || 0;
  document.getElementById('hubIndexScore').textContent = a.indexability_score || 0;
  document.getElementById('hubTotalIssues').textContent = a.issues_found || 0;
  document.getElementById('hubContentScore').textContent = a.content_score || 0;
  document.getElementById('hubPagesCount').textContent = a.pages_analyzed || 0;
  document.getElementById('hubLastAudit').textContent = new Date(a.created_at).toLocaleDateString();
  document.getElementById('hubStatus').textContent = (a.status || 'READY').toUpperCase();

  // Load CWV metrics from checks if available
  try {
    const checkRes = await fetch(`/api/audits/${a.id}/checks`, { headers: getAuthHeaders() });
    if (checkRes.ok) {
      const data = await checkRes.json();
      if (data.checks && data.checks.length > 0) {
        const cwvChecks = data.checks.filter(c => c.category === 'Core Web Vitals');
        const lcp = cwvChecks.find(c => c.check_code === 'CWV_LCP');
        const fid = cwvChecks.find(c => c.check_code === 'CWV_FID');
        const cls = cwvChecks.find(c => c.check_code === 'CWV_CLS');
        if (lcp) document.getElementById('hubLcp').textContent = lcp.actual_value || '--';
        if (fid) document.getElementById('hubFid').textContent = fid.actual_value || '--';
        if (cls) document.getElementById('hubCls').textContent = cls.actual_value || '--';
      }
    }
  } catch (err) {}

  // Fetch connections and update badges
  try {
    const connRes = await fetch(`/api/analytics/connections/${a.id}`, { headers: getAuthHeaders() });
    if (connRes.ok) {
      const connData = await connRes.json();
      const conns = connData.connections || [];
      const ga4Conn = conns.find(c => c.provider === 'ga4');
      const gscConn = conns.find(c => c.provider === 'gsc' || c.provider === 'google_search_console');
      const clarityConn = conns.find(c => c.provider === 'clarity');

      // Update Top Status Pills
      const ga4Pill = document.getElementById('wiStatusGa4');
      const gscPill = document.getElementById('wiStatusGsc');
      const clarityPill = document.getElementById('wiStatusClarity');

      if (ga4Pill) {
        if (ga4Conn && ga4Conn.connection_status === 'connected') {
          ga4Pill.className = 'pill badge-success';
          ga4Pill.innerHTML = '<i class="fa-brands fa-google"></i> GA4: Connected';
        } else {
          ga4Pill.className = 'pill badge-low';
          ga4Pill.innerHTML = '<i class="fa-brands fa-google"></i> GA4: Not Connected';
        }
      }

      if (gscPill) {
        if (gscConn && gscConn.connection_status === 'connected') {
          gscPill.className = 'pill badge-success';
          gscPill.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> GSC: Connected';
        } else {
          gscPill.className = 'pill badge-low';
          gscPill.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> GSC: Not Connected';
        }
      }

      if (clarityPill) {
        if (clarityConn && clarityConn.connection_status === 'connected') {
          clarityPill.className = 'pill badge-success';
          clarityPill.innerHTML = '<i class="fa-brands fa-microsoft"></i> Clarity: Connected';
        } else {
          clarityPill.className = 'pill badge-low';
          clarityPill.innerHTML = '<i class="fa-brands fa-microsoft"></i> Clarity: Not Connected';
        }
      }

      // Update Connection Form Badges & Values
      const cardGa4 = document.getElementById('cardBadgeGa4');
      if (cardGa4) {
        cardGa4.textContent = ga4Conn ? ga4Conn.connection_status.toUpperCase() : 'Not Connected';
        cardGa4.className = `pill badge-${ga4Conn ? 'success' : 'low'}`;
        if (ga4Conn?.property_id && document.getElementById('connInputGa4Property')) {
          document.getElementById('connInputGa4Property').value = ga4Conn.property_id;
        }
      }

      const cardGsc = document.getElementById('cardBadgeGsc');
      if (cardGsc) {
        cardGsc.textContent = gscConn ? gscConn.connection_status.toUpperCase() : 'Not Connected';
        cardGsc.className = `pill badge-${gscConn ? 'success' : 'low'}`;
        if (gscConn?.property_id && document.getElementById('connInputGscProperty')) {
          document.getElementById('connInputGscProperty').value = gscConn.property_id;
        }
      }

      const cardClarity = document.getElementById('cardBadgeClarity');
      if (cardClarity) {
        cardClarity.textContent = clarityConn ? clarityConn.connection_status.toUpperCase() : 'Not Connected';
        cardClarity.className = `pill badge-${clarityConn ? 'success' : 'low'}`;
        if (clarityConn?.property_id && document.getElementById('connInputClarityProperty')) {
          document.getElementById('connInputClarityProperty').value = clarityConn.property_id;
        }
      }

      // Freshness
      const latestSync = conns.map(c => c.last_sync_at).filter(Boolean).sort().reverse()[0];
      const syncDisplay = document.getElementById('wiLastSyncDisplay');
      if (syncDisplay) {
        syncDisplay.textContent = latestSync ? `Last synced: ${new Date(latestSync).toLocaleString()}` : 'Last synced: Never';
      }
    }
  } catch (err) {}

  // Load sub-modules according to active tab
  loadWiTrafficData();
  loadWiSearchData();
  loadWiBehaviorData();
  loadWiConversionData();
  loadWiAiData();
}
window.loadWebsiteIntelligenceView = loadWebsiteIntelligenceView;

async function loadWiTrafficData() {
  if (!currentAuditId) return;
  const dateRange = document.getElementById('wiDateRangeSelect')?.value || 'last_30_days';
  try {
    const res = await fetch(`/api/analytics/overview/${currentAuditId}?date_range=${dateRange}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const emptyState = document.getElementById('wiTrafficEmptyState');
      const content = document.getElementById('wiTrafficContent');

      if (!data.connected) {
        if (emptyState) emptyState.style.display = 'block';
        if (content) content.style.display = 'none';
        return;
      }

      if (emptyState) emptyState.style.display = 'none';
      if (content) content.style.display = 'block';

      const m = data.metrics || {};
      document.getElementById('wiKpiUsers').textContent = (m.totalUsers || 0).toLocaleString();
      document.getElementById('wiKpiNewUsers').textContent = `${(m.newUsers || 0).toLocaleString()} new users`;
      document.getElementById('wiKpiSessions').textContent = (m.sessions || 0).toLocaleString();
      document.getElementById('wiKpiEngagedSessions').textContent = `${(m.engagedSessions || 0).toLocaleString()} engaged sessions`;
      document.getElementById('wiKpiPageViews').textContent = (m.pageViews || 0).toLocaleString();
      document.getElementById('wiKpiEngagementRate').textContent = `${m.engagementRate || 0}%`;
      document.getElementById('wiKpiConversions').textContent = `${(m.conversions || 0).toLocaleString()} total conversions`;

      // Load Trend Chart
      loadWiTrafficTrend();

      // Load Channels
      loadWiTrafficChannels();
    }
  } catch (err) {
    console.error('Error loading traffic data:', err);
  }
}

async function loadWiTrafficTrend() {
  if (!currentAuditId) return;
  const dateRange = document.getElementById('wiDateRangeSelect')?.value || 'last_30_days';
  try {
    const res = await fetch(`/api/analytics/trends/${currentAuditId}?date_range=${dateRange}&metric=${wiCurrentTrendMetric}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const points = data.trend || [];
      const labels = points.map(p => p.date);
      const values = points.map(p => p.value);
      renderWiTrendChart(labels, values, wiCurrentTrendMetric.toUpperCase());
    }
  } catch (err) {}
}

function changeWiTrendMetric(metric) {
  wiCurrentTrendMetric = metric;
  ['sessions', 'users', 'page_views', 'conversions'].forEach(m => {
    const btn = document.getElementById(`btnTrend${m === 'page_views' ? 'PageViews' : m.charAt(0).toUpperCase() + m.slice(1)}`);
    if (btn) {
      if (m === metric) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });
  loadWiTrafficTrend();
}
window.changeWiTrendMetric = changeWiTrendMetric;

function renderWiTrendChart(labels, data, label) {
  const canvas = document.getElementById('wiTrafficTrendCanvas');
  if (!canvas || !window.Chart) return;
  const ctx = canvas.getContext('2d');

  if (wiTrafficTrendChart) {
    wiTrafficTrendChart.destroy();
  }

  wiTrafficTrendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels.length > 0 ? labels : ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5'],
      datasets: [{
        label: label,
        data: data.length > 0 ? data : [0, 0, 0, 0, 0],
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, grid: { color: 'rgba(148, 163, 184, 0.1)' } },
        x: { grid: { display: false } }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

async function loadWiTrafficChannels() {
  if (!currentAuditId) return;
  const dateRange = document.getElementById('wiDateRangeSelect')?.value || 'last_30_days';
  try {
    const res = await fetch(`/api/analytics/sources/${currentAuditId}?date_range=${dateRange}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const tbody = document.getElementById('wiChannelsTbody');
      if (tbody && data.channels && data.channels.length > 0) {
        const total = data.channels.reduce((s, c) => s + (c.sessions || 0), 0) || 1;
        tbody.innerHTML = data.channels.map(c => `
          <tr>
            <td><strong>${escapeHtml(c.channel)}</strong></td>
            <td>${(c.users || 0).toLocaleString()}</td>
            <td>${(c.sessions || 0).toLocaleString()}</td>
            <td>${(c.conversions || 0).toLocaleString()}</td>
            <td>${Math.round(((c.sessions || 0) / total) * 100)}%</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {}
}

async function loadWiSearchData() {
  if (!currentAuditId) return;
  const dateRange = document.getElementById('wiDateRangeSelect')?.value || 'last_30_days';
  try {
    const res = await fetch(`/api/analytics/search-performance/${currentAuditId}?date_range=${dateRange}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const emptyState = document.getElementById('wiSearchEmptyState');
      const content = document.getElementById('wiSearchContent');

      if (!data.connected) {
        if (emptyState) emptyState.style.display = 'block';
        if (content) content.style.display = 'none';
        return;
      }

      if (emptyState) emptyState.style.display = 'none';
      if (content) content.style.display = 'block';

      const m = data.metrics || {};
      document.getElementById('wiKpiClicks').textContent = (m.totalClicks || 0).toLocaleString();
      document.getElementById('wiKpiImpressions').textContent = (m.totalImpressions || 0).toLocaleString();
      document.getElementById('wiKpiAvgCtr').textContent = `${m.averageCtr || 0}%`;
      document.getElementById('wiKpiAvgPosition').textContent = m.averagePosition || '0.0';

      // Opportunity Queries
      const oppTbody = document.getElementById('wiOpportunityQueriesTbody');
      if (oppTbody && data.opportunityQueries) {
        if (data.opportunityQueries.length === 0) {
          oppTbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--secondary);">No opportunity queries detected in this period</td></tr>';
        } else {
          oppTbody.innerHTML = data.opportunityQueries.map(q => `
            <tr>
              <td><strong>${escapeHtml(q.query)}</strong></td>
              <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><a href="${escapeHtml(q.page_url)}" target="_blank" style="color: var(--primary);">${escapeHtml(q.page_url)}</a></td>
              <td>${(q.impressions || 0).toLocaleString()}</td>
              <td>${(q.clicks || 0).toLocaleString()}</td>
              <td><span class="pill badge-warning">${q.ctr || 0}%</span></td>
              <td><span class="pill badge-low">Pos ${q.position || '--'}</span></td>
              <td><button type="button" class="btn btn-sm btn-secondary" onclick="generateAiH1('${escapeHtml(q.query)}')">Optimize</button></td>
            </tr>
          `).join('');
        }
      }

      // Top Queries Table
      const topTbody = document.getElementById('wiTopQueriesTbody');
      if (topTbody && data.topQueries) {
        if (data.topQueries.length === 0) {
          topTbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--secondary);">No search queries available</td></tr>';
        } else {
          topTbody.innerHTML = data.topQueries.map(q => `
            <tr>
              <td><strong>${escapeHtml(q.query)}</strong></td>
              <td style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(q.page_url)}</td>
              <td>${(q.clicks || 0).toLocaleString()}</td>
              <td>${(q.impressions || 0).toLocaleString()}</td>
              <td>${q.ctr || 0}%</td>
              <td>${q.position || '--'}</td>
            </tr>
          `).join('');
        }
      }
    }
  } catch (err) {}
}

async function loadWiCorrelationData() {
  if (!currentAuditId) return;
  const tbody = document.getElementById('wiCorrelationTbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: var(--secondary); padding: 2rem;">Loading correlation matrix...</td></tr>';
  try {
    const res = await fetch(`/api/analytics/correlation/${currentAuditId}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const pages = data.correlatedPages || [];
      if (tbody) {
        if (pages.length === 0) {
          tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: var(--secondary); padding: 2rem;">No audit pages available for correlation analysis</td></tr>';
        } else {
          tbody.innerHTML = pages.map(p => {
            const badgeClass = p.seoScore >= 80 ? 'badge-success' : (p.seoScore >= 60 ? 'badge-warning' : 'badge-critical');
            return `
              <tr>
                <td style="max-width: 280px;">
                  <strong style="display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(p.title)}">${escapeHtml(p.title)}</strong>
                  <span style="font-size: 0.75rem; color: var(--secondary); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(p.url)}</span>
                </td>
                <td><span class="pill ${badgeClass}">${p.seoScore}</span></td>
                <td><span class="pill badge-${p.isIndexable ? 'success' : 'low'}">${p.isIndexable ? 'Yes' : 'No'}</span></td>
                <td>${(p.organicClicks || 0).toLocaleString()}</td>
                <td>${(p.organicImpressions || 0).toLocaleString()}</td>
                <td>${p.ctr != null ? p.ctr + '%' : '--'}</td>
                <td>${p.averagePosition != null ? p.averagePosition : '--'}</td>
                <td>${(p.pageViews || 0).toLocaleString()}</td>
                <td>${(p.conversions || 0).toLocaleString()}</td>
                <td><span class="pill badge-${p.opportunityLabel.includes('Risk') ? 'critical' : (p.opportunityLabel.includes('High') ? 'warning' : 'low')}">${escapeHtml(p.opportunityLabel)}</span></td>
              </tr>
            `;
          }).join('');
        }
      }
    }
  } catch (err) {
    console.error('Error loading correlation data:', err);
  }
}
window.loadWiCorrelationData = loadWiCorrelationData;

async function loadWiBehaviorData() {
  if (!currentAuditId) return;
  try {
    const res = await fetch(`/api/analytics/visitor-behavior/${currentAuditId}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const emptyState = document.getElementById('wiBehaviorEmptyState');
      const content = document.getElementById('wiBehaviorContent');

      if (!data.connected) {
        if (emptyState) emptyState.style.display = 'block';
        if (content) content.style.display = 'none';
        return;
      }

      if (emptyState) emptyState.style.display = 'none';
      if (content) content.style.display = 'block';

      const b = data.behavior || {};
      document.getElementById('wiKpiRageClicks').textContent = `${b.rageClicksRate || 0}%`;
      document.getElementById('wiKpiDeadClicks').textContent = `${b.deadClicksRate || 0}%`;
      document.getElementById('wiKpiScrollDepth').textContent = `${b.averageScrollDepth || 0}%`;
      if (b.deepLinkToDashboard && document.getElementById('wiClarityDeepLink')) {
        document.getElementById('wiClarityDeepLink').href = b.deepLinkToDashboard;
      }
    }
  } catch (err) {}
}

async function loadWiConversionData() {
  if (!currentAuditId) return;
  const dateRange = document.getElementById('wiDateRangeSelect')?.value || 'last_30_days';
  try {
    const res = await fetch(`/api/analytics/conversions/${currentAuditId}?date_range=${dateRange}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      document.getElementById('wiFunnelConversions').textContent = (data.totalConversions || 0).toLocaleString();
      document.getElementById('wiFunnelLeads').textContent = (data.connectedLeadsCount || 0).toLocaleString();

      // Funnel sessions & engaged from traffic KPI if present
      document.getElementById('wiFunnelSessions').textContent = document.getElementById('wiKpiSessions')?.textContent || '0';
      document.getElementById('wiFunnelEngaged').textContent = document.getElementById('wiKpiEngagedSessions')?.textContent.split(' ')[0] || '0';

      // Converting Sources
      const convTbody = document.getElementById('wiConvertingSourcesTbody');
      if (convTbody && data.convertingSources) {
        if (data.convertingSources.length === 0) {
          convTbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--secondary);">No conversion events recorded</td></tr>';
        } else {
          convTbody.innerHTML = data.convertingSources.map(c => `
            <tr>
              <td><strong>${escapeHtml(c.channel)}</strong></td>
              <td>${(c.sessions || 0).toLocaleString()}</td>
              <td>${(c.conversions || 0).toLocaleString()}</td>
              <td>${c.sessions > 0 ? ((c.conversions / c.sessions) * 100).toFixed(1) + '%' : '0%'}</td>
            </tr>
          `).join('');
        }
      }

      // Connected CRM Leads
      const leadsTbody = document.getElementById('wiConnectedLeadsTbody');
      if (leadsTbody && data.leads) {
        if (data.leads.length === 0) {
          leadsTbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--secondary);">No CRM leads associated with this domain</td></tr>';
        } else {
          leadsTbody.innerHTML = data.leads.map(l => `
            <tr>
              <td><strong>${escapeHtml(l.name)}</strong></td>
              <td>${escapeHtml(l.company || '--')}</td>
              <td>${escapeHtml(l.website || '--')}</td>
              <td><span class="pill badge-low">${escapeHtml(l.source || 'Organic')}</span></td>
              <td><span class="pill badge-high">${l.lead_score || 0}</span></td>
              <td><span class="pill badge-success">${escapeHtml(l.status || 'New')}</span></td>
            </tr>
          `).join('');
        }
      }
    }
  } catch (err) {}
}

async function loadWiAiData() {
  if (!currentAuditId) return;
  try {
    const res = await fetch(`/api/analytics/ai-insights/${currentAuditId}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const container = document.getElementById('wiAiContainer');
      if (!container) return;

      const items = [];
      if (data.anomalies && data.anomalies.length > 0) {
        data.anomalies.forEach(a => {
          items.push(`
            <div class="card" style="padding: 1.25rem; border-left: 4px solid var(--critical); background: linear-gradient(135deg, rgba(239, 68, 68, 0.04), transparent);">
              <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem;">
                <span class="pill badge-critical">${escapeHtml(a.severity || 'CRITICAL')}</span>
                <strong style="color: var(--text-dark);">${escapeHtml(a.title)}</strong>
              </div>
              <p style="font-size: 0.85rem; color: var(--secondary); margin-bottom: 0.5rem;">${escapeHtml(a.description)}</p>
              ${a.affectedPages ? `<div style="font-size: 0.75rem; color: var(--text-dark);">Affected: ${a.affectedPages.map(p => `<code>${escapeHtml(p)}</code>`).join(' ')}</div>` : ''}
            </div>
          `);
        });
      }

      if (data.insights && data.insights.length > 0) {
        data.insights.forEach(ins => {
          items.push(`
            <div class="card" style="padding: 1.25rem; border-left: 4px solid var(--primary);">
              <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem;">
                <span class="pill badge-high">${escapeHtml(ins.type || 'INSIGHT')}</span>
                <strong style="color: var(--text-dark);">${escapeHtml(ins.title)}</strong>
              </div>
              <p style="font-size: 0.85rem; color: var(--secondary); margin-bottom: 0.5rem;">${escapeHtml(ins.description)}</p>
              ${ins.recommendation ? `<div style="font-size: 0.8rem; color: var(--primary); font-weight: 600;"><i class="fa-solid fa-lightbulb"></i> ${escapeHtml(ins.recommendation)}</div>` : ''}
            </div>
          `);
        });
      }

      if (items.length === 0) {
        container.innerHTML = `
          <div class="card" style="padding: 2rem; text-align: center;">
            <p style="color: var(--secondary); margin: 0;">${escapeHtml(data.message || 'No traffic anomalies detected. Connect live providers to enable AI growth recommendations.')}</p>
          </div>
        `;
      } else {
        container.innerHTML = items.join('');
      }
    }
  } catch (err) {}
}

// ─── Phase G & H: Gap Analysis & Cannibalization ────────────────────────
async function fetchCannibalizationData() {
  if (!currentAuditId) return;
  try {
    const res = await fetch(`/api/content/cannibalization/${currentAuditId}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const card = document.getElementById('cannibalizationCard');
      const tbody = document.getElementById('cannibalizationTbody');
      
      if (data.cannibalization && data.cannibalization.length > 0) {
        if (card) card.style.display = 'block';
        if (tbody) {
          tbody.innerHTML = data.cannibalization.map(c => `
            <tr>
              <td><strong>${escapeHtml(c.keyword)}</strong></td>
              <td>${c.competing_pages.map(p => `<div style="font-size:0.8rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:200px;" title="${escapeHtml(p)}">${escapeHtml(p)}</div>`).join('')}</td>
              <td><span class="pill badge-${c.severity === 'high' ? 'critical' : 'warning'}">${escapeHtml(c.severity)}</span></td>
              <td style="font-size:0.85rem;">${escapeHtml(c.recommendation)}</td>
            </tr>
          `).join('');
        }
      } else {
        if (card) card.style.display = 'none';
      }
    }
  } catch (e) {
    console.warn('Failed to load cannibalization:', e);
  }
}
window.fetchCannibalizationData = fetchCannibalizationData;

async function fetchCompetitorGaps(compAuditId) {
  if (!currentAuditId || !compAuditId) return;
  try {
    const res = await fetch(`/api/content/keywords/gaps/${currentAuditId}/${compAuditId}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      const kwCard = document.getElementById('keywordGapsCard');
      const kwTbody = document.getElementById('keywordGapsTbody');
      const contentCard = document.getElementById('contentGapsCard');
      const contentTbody = document.getElementById('contentGapsTbody');

      if (data.keyword_gaps && data.keyword_gaps.length > 0) {
        if (kwCard) kwCard.style.display = 'block';
        if (kwTbody) {
          kwTbody.innerHTML = data.keyword_gaps.map(g => `
            <tr>
              <td><strong>${escapeHtml(g.keyword)}</strong></td>
              <td>${escapeHtml(g.search_volume.toString())}</td>
              <td style="font-size:0.8rem;">${escapeHtml(g.opportunity)}</td>
            </tr>
          `).join('');
        }
      } else {
        if (kwCard) kwCard.style.display = 'none';
      }

      if (data.content_gaps && data.content_gaps.length > 0) {
        if (contentCard) contentCard.style.display = 'block';
        if (contentTbody) {
          contentTbody.innerHTML = data.content_gaps.map(g => `
            <tr>
              <td><strong>${escapeHtml(g.topic)}</strong></td>
              <td style="font-size:0.8rem;">${escapeHtml(g.recommendation)}</td>
            </tr>
          `).join('');
        }
      } else {
        if (contentCard) contentCard.style.display = 'none';
      }
    }
  } catch (e) {
    console.warn('Failed to load gaps:', e);
  }
}
window.fetchCompetitorGaps = fetchCompetitorGaps;


// ─── PHASE L: GROWTH, LEADS & MARKETING ──────────────────────────────────────

function switchGrowthTab(tabName, btnElement) {
  document.querySelectorAll('.growth-subtab').forEach(el => el.style.display = 'none');
  const target = document.getElementById('growthTab-' + tabName);
  if (target) target.style.display = 'block';

  if (btnElement) {
    const parent = btnElement.closest('.tabs');
    if (parent) {
      parent.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
      btnElement.classList.add('active');
    }
  }
}
window.switchGrowthTab = switchGrowthTab;

async function loadGrowthView() {
  try {
    const [leadsRes, liRes, mktgRes] = await Promise.all([
      fetch('/api/growth/leads', { headers: getAuthHeaders() }).then(r => r.json()).catch(() => ({})),
      fetch('/api/growth/linkedin', { headers: getAuthHeaders() }).then(r => r.json()).catch(() => ({})),
      fetch('/api/growth/marketing', { headers: getAuthHeaders() }).then(r => r.json()).catch(() => ({}))
    ]);

    const leadsTbody = document.getElementById('leadsTableBody');
    if (leadsTbody && leadsRes.success) {
      if (leadsRes.leads.length > 0) {
        leadsTbody.innerHTML = leadsRes.leads.map(l => `
          <tr>
            <td><strong>${escapeHtml(l.name)}</strong></td>
            <td>${escapeHtml(l.company)}</td>
            <td>${escapeHtml(l.source)}</td>
            <td><span class="pill badge-high">${l.lead_score}</span></td>
            <td><span class="pill badge-info">${escapeHtml(l.status)}</span></td>
          </tr>
        `).join('');
      } else {
        leadsTbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--secondary);">No leads found.</td></tr>';
      }
    }

    const liTbody = document.getElementById('linkedinTableBody');
    if (liTbody && liRes.success) {
      if (liRes.campaigns.length > 0) {
        liTbody.innerHTML = liRes.campaigns.map(c => `
          <tr>
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>${c.impressions}</td>
            <td>${c.engagement_rate}%</td>
            <td>${c.leads_generated}</td>
            <td><span class="pill badge-primary">${escapeHtml(c.status)}</span></td>
          </tr>
        `).join('');
      } else {
        liTbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:1.5rem; color:var(--secondary);">No LinkedIn campaigns found.</td></tr>';
      }
    }

    const mkTbody = document.getElementById('marketingTableBody');
    if (mkTbody && mktgRes.success) {
      if (mktgRes.campaigns.length > 0) {
        mkTbody.innerHTML = mktgRes.campaigns.map(c => `
          <tr>
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>${escapeHtml(c.type)}</td>
            <td>${c.roi}%</td>
            <td>${c.connected_leads}</td>
          </tr>
        `).join('');
      } else {
        mkTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:1.5rem; color:var(--secondary);">No marketing campaigns found.</td></tr>';
      }
    }
  } catch (e) {
    console.warn('Failed to load growth data:', e);
  }
}
window.loadGrowthView = loadGrowthView;

async function createNewLead() {
  const name = prompt("Enter Lead Name:");
  if (!name) return;
  const company = prompt("Enter Company:");
  try {
    const res = await fetch('/api/growth/leads', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name, company, source: 'Manual', status: 'New', lead_score: 10 })
    });
    if (res.ok) {
      showToast('Lead created successfully', 'low');
      loadGrowthView();
    }
  } catch(e) {}
}
window.createNewLead = createNewLead;

async function createLinkedInCampaign() {
  const name = prompt("Enter LinkedIn Campaign Name:");
  if (!name) return;
  try {
    const res = await fetch('/api/growth/linkedin', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name, status: 'Active' })
    });
    if (res.ok) {
      showToast('Campaign created', 'low');
      loadGrowthView();
    }
  } catch(e) {}
}
window.createLinkedInCampaign = createLinkedInCampaign;

async function createMarketingCampaign() {
  const name = prompt("Enter Marketing Campaign Name:");
  if (!name) return;
  try {
    const res = await fetch('/api/growth/marketing', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name, type: 'Email' })
    });
    if (res.ok) {
      showToast('Campaign created', 'low');
      loadGrowthView();
    }
  } catch(e) {}
}
window.createMarketingCampaign = createMarketingCampaign;
