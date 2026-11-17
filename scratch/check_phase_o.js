const fs = require('fs');

if (fs.existsSync('scripts/test_phase_O_automation.js')) {
  console.log(fs.readFileSync('scripts/test_phase_O_automation.js', 'utf8').slice(0, 500));
} else if (fs.existsSync('test_phase_O_automation.js')) {
  console.log(fs.readFileSync('test_phase_O_automation.js', 'utf8').slice(0, 500));
}

