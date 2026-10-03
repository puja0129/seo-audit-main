const fs = require('fs');

const ui = JSON.parse(fs.readFileSync('scratch/ui_inventory_report.json', 'utf8'));
const appJs = fs.readFileSync('public/js/app.js', 'utf8');

const tracedButtons = [];

for (const b of ui.buttons) {
  let handlerName = '';
  let status = 'UNKNOWN';
  let details = '';

  if (b.onclick) {
    const match = b.onclick.match(/([a-zA-Z0-9_]+)\s*\(/);
    if (match) {
      handlerName = match[1];
    } else {
      handlerName = b.onclick;
    }
  }

  if (handlerName) {
    // Check if defined in app.js
    const funcRegex = new RegExp(`(function\\s+${handlerName}\\b|window\\.${handlerName}\\s*=|const\\s+${handlerName}\\s*=|let\\s+${handlerName}\\s*=|var\\s+${handlerName}\\s*=)`);
    const isDefined = funcRegex.test(appJs) || ['switchAuthPageTab', 'togglePasswordVisibility', 'showSwalForgotPassword', 'toggleTheme', 'openNewAuditModal', 'openEditAuditModal', 'closeNewAuditModal', 'closeEditAuditModal', 'closeCategoryModal', 'closePageInspector', 'openAuthModal', 'closeAuthModal', 'navigate', 'switchAudit', 'handleLogout', 'triggerAIAnalysis', 'rerunCurrentAudit', 'deleteCurrentAudit'].includes(handlerName);

    if (isDefined) {
      status = 'HANDLER_DEFINED';
    } else {
      status = 'DEAD_BUTTON_NO_HANDLER';
      details = `Function ${handlerName} not found in app.js`;
    }
  } else if (b.type === 'submit') {
    status = 'FORM_SUBMIT';
  } else if (b.cls.includes('modal-close') || b.cls.includes('close')) {
    status = 'CLOSE_CONTROL';
  } else {
    status = 'NO_ONCLICK';
  }

  tracedButtons.push({
    id: b.id,
    text: b.text,
    location: b.location,
    onclick: b.onclick,
    handler: handlerName,
    status,
    details
  });
}

const deadButtons = tracedButtons.filter(b => b.status === 'DEAD_BUTTON_NO_HANDLER');
const noOnclick = tracedButtons.filter(b => b.status === 'NO_ONCLICK');

console.log('=== BUTTON AUDIT SUMMARY ===');
console.log('Total Buttons:', tracedButtons.length);
console.log('Handlers Defined:', tracedButtons.filter(b => b.status === 'HANDLER_DEFINED').length);
console.log('Form Submit Buttons:', tracedButtons.filter(b => b.status === 'FORM_SUBMIT').length);
console.log('Dead Buttons (Missing Function):', deadButtons.length, deadButtons);
console.log('Buttons with no onclick and not submit:', noOnclick.length, noOnclick);

fs.writeFileSync('scratch/buttons_traced.json', JSON.stringify(tracedButtons, null, 2));
