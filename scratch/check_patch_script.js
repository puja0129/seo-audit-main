const fs = require('fs');

if (fs.existsSync('scratch/patch_report_service_unavailable.js')) {
  console.log('scratch/patch_report_service_unavailable.js exists. Length:', fs.readFileSync('scratch/patch_report_service_unavailable.js', 'utf8').length);
} else {
  console.log('scratch/patch_report_service_unavailable.js does not exist.');
}

