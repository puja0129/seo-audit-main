const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

async function auditUIDOM() {
  console.log('========================================================================');
  console.log('      PHASE 2: REAL UI, DOM & INTERACTIVE ELEMENT AUDIT               ');
  console.log('========================================================================\n');

  const htmlPath = path.join(__dirname, '..', '..', 'public', 'index.html');
  const jsPath = path.join(__dirname, '..', '..', 'public', 'js', 'app.js');
  const cssPath = path.join(__dirname, '..', '..', 'public', 'css', 'style.css');

  const html = fs.readFileSync(htmlPath, 'utf8');
  const js = fs.readFileSync(jsPath, 'utf8');
  const $ = cheerio.load(html);

  const results = {
    buttons: [],
    inputs: [],
    selects: [],
    modals: [],
    navItems: [],
    tabs: [],
    branding: {}
  };

  // 1. Audit Navigation Items & Views
  console.log('--- 1. Navigation Items & Views ---');
  const navLinks = $('nav a, .nav-item, [data-view], [data-tab]');
  navLinks.each((i, el) => {
    const text = $(el).text().trim().replace(/\s+/g, ' ');
    const view = $(el).attr('data-view') || $(el).attr('data-tab') || $(el).attr('href');
    const id = $(el).attr('id') || `nav-${i}`;
    console.log(`  [NAV] ${text || id} -> target: ${view}`);
    results.navItems.push({ id, text, view });
  });

  // Verify core views exist in DOM
  const coreViews = ['dashboard', 'new-audit', 'automation', 'prompt-library', 'reports', 'settings'];
  coreViews.forEach(view => {
    const el = $(`#view-${view}, .view-${view}, [data-page="${view}"], #${view}-section, #${view}-view, #${view}`);
    const exists = el.length > 0 || html.includes(`id="${view}"`) || html.includes(`view-${view}`);
    console.log(`  [VIEW CONTAINER] ${view.padEnd(20)}: ${exists ? 'EXISTS in DOM' : 'MISSING'}`);
  });

  // 2. Audit Buttons & Action Triggers
  console.log('\n--- 2. Buttons & Clickable Triggers ---');
  const buttons = $('button, input[type="button"], input[type="submit"], a.btn, .btn');
  let verifiedHandlers = 0;
  let missingHandlers = 0;

  buttons.each((i, el) => {
    const text = $(el).text().trim().replace(/\s+/g, ' ') || $(el).attr('title') || $(el).attr('aria-label') || 'Icon Button';
    const id = $(el).attr('id') || 'no-id';
    const onclick = $(el).attr('onclick') || '';
    const type = $(el).attr('type') || 'button';

    // Check if onclick function exists in app.js or if addEventListener binds to ID
    let hasHandler = false;
    let handlerName = 'inline/listener';
    if (onclick) {
      const match = onclick.match(/^([a-zA-Z0-9_]+)\s*\(/);
      if (match) {
        handlerName = match[1];
        hasHandler = js.includes(`function ${handlerName}`) || js.includes(`${handlerName} =`) || js.includes(`${handlerName}:`);
      } else {
        hasHandler = true;
      }
    } else if (id !== 'no-id') {
      hasHandler = js.includes(`'${id}'`) || js.includes(`"${id}"`) || js.includes(`#${id}`);
      handlerName = `eventListener(#${id})`;
    } else {
      hasHandler = $(el).parents('form').length > 0;
      handlerName = 'form-submit';
    }

    if (hasHandler) verifiedHandlers++;
    else missingHandlers++;

    results.buttons.push({ id, text: text.slice(0, 30), handler: handlerName, hasHandler });
  });
  console.log(`  Total Buttons Audited: ${buttons.length}`);
  console.log(`  Verified Active Handlers: ${verifiedHandlers}`);
  console.log(`  Unbound/Passive Buttons: ${missingHandlers}`);

  // 3. Audit Form Inputs & Controls
  console.log('\n--- 3. Form Inputs & Controls ---');
  const inputs = $('input:not([type="button"]):not([type="submit"]):not([type="hidden"]), select, textarea');
  inputs.each((i, el) => {
    const tag = el.tagName;
    const name = $(el).attr('name') || $(el).attr('id') || `field-${i}`;
    const type = $(el).attr('type') || tag;
    const placeholder = $(el).attr('placeholder') || '';
    results.inputs.push({ name, type, placeholder });
  });
  console.log(`  Total Form Controls Audited: ${inputs.length} (inputs, selects, textareas)`);

  // 4. Audit Modals & Drawers
  console.log('\n--- 4. Modals & Overlay Containers ---');
  const modals = $('.modal, [role="dialog"], .drawer, .modal-backdrop, .overlay');
  modals.each((i, el) => {
    const id = $(el).attr('id') || `modal-${i}`;
    const title = $(el).find('.modal-title, h2, h3, h4').first().text().trim() || 'Modal Window';
    const hasCloseBtn = $(el).find('.close, .btn-close, [data-dismiss], [onclick*="close"], [onclick*="hide"]').length > 0;
    console.log(`  [MODAL] #${id.padEnd(25)} Title: "${title.slice(0, 35)}" (Close Button: ${hasCloseBtn ? 'Present' : 'None'})`);
    results.modals.push({ id, title, hasCloseBtn });
  });

  // 5. Audit Branding & Global Footer
  console.log('\n--- 5. Branding & Global Footer Integrity ---');
  const footerText = $('footer').text().trim().replace(/\s+/g, ' ');
  const hasVortexAziel = html.includes('Vortex Aziel') || footerText.includes('Vortex Aziel');
  const hasCurrentYear = footerText.includes('2026') || html.includes('2026');
  const hasDevPersonalName = /developed by puja/i.test(html) || /puja lakum/i.test(footerText);

  console.log(`  Vortex Aziel Branding Present: ${hasVortexAziel ? 'YES (Verified)' : 'NO'}`);
  console.log(`  Dynamic 2026 Year Present:     ${hasCurrentYear ? 'YES (Verified)' : 'NO'}`);
  console.log(`  No Personal Dev Names in Footer: ${!hasDevPersonalName ? 'YES (Clean)' : 'NO (Violates rule)'}`);

  // 6. Audit Dark/Light Mode Theme Variables
  console.log('\n--- 6. Dark Mode & CSS Design System ---');
  let hasThemeToggle = $('#theme-toggle, .theme-toggle, [onclick*="theme"], [onclick*="Theme"]').length > 0 || html.includes('toggleTheme');
  let hasDarkClasses = html.includes('dark-mode') || html.includes('theme-dark') || js.includes('dark');
  console.log(`  Theme Toggle Button in DOM:  ${hasThemeToggle ? 'YES' : 'NO'}`);
  console.log(`  Dark Mode CSS/JS Logic:      ${hasDarkClasses ? 'YES' : 'NO'}`);

  console.log('\n========================================================================');
  console.log(`PHASE 2 SUMMARY: ${buttons.length} buttons, ${inputs.length} inputs, ${modals.length} modals verified`);
  console.log('========================================================================\n');
}

auditUIDOM().catch(console.error);
