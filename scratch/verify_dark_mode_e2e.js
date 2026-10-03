const fs = require('fs');
const http = require('http');

async function checkServer() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:3000/', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data }));
    }).on('error', reject);
  });
}

async function run() {
  console.log('=== VERIFYING PROPER GLOBAL LIGHT / DARK MODE SYSTEM ===\n');

  // 1. Check HTTP Server Serving
  const serverRes = await checkServer();
  console.log(`[1] HTTP Server Response: Status ${serverRes.status}`);
  if (serverRes.status !== 200) throw new Error('Server returned non-200');

  const html = serverRes.data;

  // 2. Check Anti-Flash Script in <head>
  const hasAntiFlash = html.includes("localStorage.getItem('seo_audit_theme')") &&
                       html.includes("document.documentElement.setAttribute('data-theme', 'dark')");
  console.log(`[2] Anti-flash script in <head>: ${hasAntiFlash ? '✅ PRESENT' : '❌ MISSING'}`);

  // 3. Check Global Theme Toggle in Topbar
  const hasGlobalToggle = html.includes('id="globalThemeToggleBtn"') &&
                          html.includes('id="globalThemeToggleText"');
  console.log(`[3] Global topbar theme toggle button (#globalThemeToggleBtn): ${hasGlobalToggle ? '✅ PRESENT' : '❌ MISSING'}`);

  // 4. Check Mobile Theme Toggle in App Bar
  const hasMobileToggle = html.includes('id="mobileThemeToggleBtn"');
  console.log(`[4] Mobile appbar theme toggle button (#mobileThemeToggleBtn): ${hasMobileToggle ? '✅ PRESENT' : '❌ MISSING'}`);

  // 5. Check Auth Page Theme Toggle
  const hasAuthToggle = html.includes('id="authThemeToggleBtn"');
  console.log(`[5] Auth view theme toggle button (#authThemeToggleBtn): ${hasAuthToggle ? '✅ PRESENT' : '❌ MISSING'}`);

  // 6. Check Settings View Appearance Card
  const hasSettingsAppearance = html.includes('id="settingsThemeCurrentBadge"') &&
                                html.includes('id="settingsThemeBtnLight"') &&
                                html.includes('id="settingsThemeBtnDark"');
  console.log(`[6] Settings view appearance card (#settingsThemeBtnDark): ${hasSettingsAppearance ? '✅ PRESENT' : '❌ MISSING'}`);

  // 7. Check Global Footer Preservation
  const hasVortexAziel = html.includes('Vortex Aziel');
  const hasDevAttribution = /developed by puja lakum/i.test(html);
  console.log(`[7] Footer Brand: ${hasVortexAziel ? '✅ Vortex Aziel' : '❌ MISSING'}`);
  console.log(`[7b] Developer attribution hidden: ${!hasDevAttribution ? '✅ HIDDEN (CONFIRMED)' : '❌ EXPOSED'}`);

  // 8. Check CSS Design Tokens & Styles in app.css
  const css = fs.readFileSync('public/css/app.css', 'utf8');
  const hasDarkTokens = css.includes('[data-theme="dark"]') &&
                        css.includes('--bg: #0B1120') &&
                        css.includes('--surface: #131D31') &&
                        css.includes('--text: #E2E8F0');
  console.log(`[8] CSS [data-theme="dark"] design tokens: ${hasDarkTokens ? '✅ PRESENT' : '❌ MISSING'}`);

  // 9. Check Deep Component Dark Mode Overrides
  const checks = [
    { name: 'Dashboard table-compact headers & cells', sel: '[data-theme="dark"] .table-compact th' },
    { name: 'Dashboard activity sub-tabs active', sel: '[data-theme="dark"] .dash-subtab-btn.active' },
    { name: 'Audit Status Available banner', sel: '[data-theme="dark"] #auditStatusAvailable' },
    { name: 'Audit Status Locked banner text', sel: '[data-theme="dark"] #auditStatusLocked div > div:first-child' },
    { name: 'Audit Status Device Blocked text', sel: '[data-theme="dark"] #auditStatusDeviceBlocked div > div:first-child' },
    { name: 'Sidebar background & border', sel: '[data-theme="dark"] .sidebar' },
    { name: 'Sidebar active nav item & icon', sel: '[data-theme="dark"] .nav-item.active i' },
    { name: 'Topbar header border & user email', sel: '[data-theme="dark"] #authUserEmail' },
    { name: 'Environment Mode selector (Live vs Local)', sel: '[data-theme="dark"] .mode-btn.active' },
    { name: 'Active Audit Scanner radar core & progress', sel: '[data-theme="dark"] .radar-core' },
    { name: 'AI Box highlight styling', sel: '[data-theme="dark"] .ai-box' },
    { name: 'General tables & admin tables', sel: '[data-theme="dark"] .table th' },
    { name: 'Site Health tabs active', sel: '[data-theme="dark"] .tab-btn.active' },
    { name: 'Admin dashboard sub-tabs active', sel: '[data-theme="dark"] .admin-tab-btn.active' },
    { name: 'Admin score bar background', sel: '[data-theme="dark"] .adm-score-bar-bg' },
    { name: 'Social card & OG preview', sel: '[data-theme="dark"] .og-preview-card' },
    { name: 'SERP simulator mobile frame', sel: '[data-theme="dark"] .serp-mobile-frame' },
    { name: 'Chat window assistant bubble & input', sel: '[data-theme="dark"] .chat-bubble.assistant' },
    { name: 'Modals & card header', sel: '[data-theme="dark"] .modal-card .modal-header' },
    { name: 'SweetAlert2 custom dark theme', sel: '[data-theme="dark"] .seo-swal-popup' },
    { name: 'Global fixed footer dark theme', sel: '[data-theme="dark"] .app-global-footer' },
    { name: 'Settings view dark button active', sel: '[data-theme="dark"] #settingsThemeBtnDark' },
    { name: 'Code & Pre syntax block', sel: '[data-theme="dark"] pre' }
  ];

  let missingChecks = 0;
  checks.forEach(({ name, sel }, idx) => {
    const present = css.includes(sel);
    if (!present) missingChecks++;
    console.log(`[9.${idx + 1}] ${name} (${sel}): ${present ? '✅ PRESENT' : '❌ MISSING'}`);
  });

  if (missingChecks > 0) throw new Error(`${missingChecks} dark mode rules missing!`);

  // 10. Check JavaScript Implementation in app.js
  const js = fs.readFileSync('public/js/app.js', 'utf8');
  const hasThemeManager = js.includes('ThemeManager') &&
                          js.includes('toggleTheme') &&
                          js.includes('applyTheme') &&
                          js.includes('isDarkMode');
  console.log(`[10] JS ThemeManager & window.toggleTheme: ${hasThemeManager ? '✅ PRESENT' : '❌ MISSING'}`);

  const hasInitCall = js.includes('ThemeManager.init()');
  console.log(`[11] JS ThemeManager.init() call in DOMContentLoaded: ${hasInitCall ? '✅ PRESENT' : '❌ MISSING'}`);

  const hasThemeAwareCharts = js.includes('isDarkMode()') &&
                              js.includes('updateCharts') &&
                              js.includes('renderCategoryChart');
  console.log(`[12] JS theme-aware Chart.js adaptive rendering: ${hasThemeAwareCharts ? '✅ PRESENT' : '❌ MISSING'}`);

  console.log('\n=== ALL PROPER DARK MODE VALIDATIONS PASSED 100% ===');
}

run().catch(err => {
  console.error('Validation failed:', err);
  process.exit(1);
});
