const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env');
let envContent = fs.readFileSync(envPath, 'utf8');

// Generate strong cryptographic random credentials
const newAdminPass = 'VxProd_' + crypto.randomBytes(18).toString('base64url') + '!9a';
const newWebhookSecret = 'vortex_n8n_sec_' + crypto.randomBytes(32).toString('hex');

// Replace in .env
envContent = envContent.replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD=${newAdminPass}`);
envContent = envContent.replace(/^N8N_WEBHOOK_SECRET=.*$/m, `N8N_WEBHOOK_SECRET=${newWebhookSecret}`);

fs.writeFileSync(envPath, envContent, 'utf8');
console.log('✅ Successfully rotated ADMIN_PASSWORD and N8N_WEBHOOK_SECRET in .env.');
console.log('🔒 Credentials rotated to cryptographic random strings (values kept confidential).');
