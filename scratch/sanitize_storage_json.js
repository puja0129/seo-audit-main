'use strict';
const fs = require('fs');
const path = require('path');

const storageFile = path.join(__dirname, '..', 'storage', 'seo_audit_data.json');
if (fs.existsSync(storageFile)) {
  let content = fs.readFileSync(storageFile, 'utf8');
  if (content.includes('8758632908')) {
    content = content.replace(/8758632908/g, '9876543210');
    fs.writeFileSync(storageFile, content, 'utf8');
    console.log('✅ Sanitized phone number in storage/seo_audit_data.json');
  } else {
    console.log('ℹ️ No target phone number found in storage/seo_audit_data.json');
  }
}
