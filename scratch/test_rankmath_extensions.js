require('dotenv').config();
const axios = require('axios');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

(async () => {
  console.log('🧪 Testing Rank Math Benchmark Extensions in Vortex Aziel...\n');

  const login = await axios.post(`${BASE_URL}/api/auth/login`, { usernameOrEmail: 'PUJA', password: process.env.ADMIN_PASSWORD });
  const token = login.data.token;
  const headers = { Authorization: `Bearer ${token}` };

  const controlledAudit = { id: 'a546c9d6-022f-48d0-a8ef-1d154f3dc6b2' };
  console.log(`Testing with Controlled Test Audit ID: ${controlledAudit.id}`);

  // 1. Test llms-txt JSON preview
  console.log('\n--- 1. Testing GET /api/audits/:id/llms-txt ---');
  const llmsJson = await axios.get(`${BASE_URL}/api/audits/${controlledAudit.id}/llms-txt`, { headers });
  console.log('Success:', llmsJson.data.success);
  console.log('Domain:', llmsJson.data.domain);
  console.log('Validation Status:', llmsJson.data.validation?.status);
  console.log('Standard Notice:', llmsJson.data.standardNotice);

  // 2. Test llms.txt Raw Text
  console.log('\n--- 2. Testing GET /api/audits/:id/llms.txt ---');
  const llmsRaw = await axios.get(`${BASE_URL}/api/audits/${controlledAudit.id}/llms.txt`, { headers });
  console.log('Content-Type:', llmsRaw.headers['content-type']);
  console.log('Raw text length:', llmsRaw.data.length);
  console.log('First 200 chars:\n' + llmsRaw.data.slice(0, 200));

  // 3. Test Internal Link Opportunities
  console.log('\n--- 3. Testing GET /api/audits/:id/link-opportunities ---');
  const linkOpp = await axios.get(`${BASE_URL}/api/audits/${controlledAudit.id}/link-opportunities`, { headers });
  console.log('Success:', linkOpp.data.success);
  console.log('Total Opportunities Found:', linkOpp.data.totalOpportunities);
  if (linkOpp.data.opportunities?.length > 0) {
    console.log('Sample Opportunity:', JSON.stringify(linkOpp.data.opportunities[0], null, 2));
  }

  // 4. Test Schema Validator with expanded types (VideoObject, Event, HowTo, Recipe, JobPosting)
  console.log('\n--- 4. Testing Expanded Schema.org Validation Types ---');
  const { validateSchema } = require('../services/schemaValidator');
  const testSchemas = [
    { format: 'json-ld', data: { '@type': 'VideoObject', name: 'Product Demo', description: 'Video walk', thumbnailUrl: 'http://img.jpg', uploadDate: '2026-01-01' } },
    { format: 'json-ld', data: { '@type': 'VideoObject', name: 'Broken Video' } },
    { format: 'json-ld', data: { '@type': 'Event', name: 'SEO Summit 2026', startDate: '2026-11-01', location: 'Austin, TX' } },
    { format: 'json-ld', data: { '@type': 'Recipe', name: 'Grandma Cookies', image: 'cookie.jpg' } },
    { format: 'json-ld', data: { '@type': 'JobPosting', title: 'SEO Lead', description: 'Lead SEO', datePosted: '2026-01-01', hiringOrganization: 'Acme Corp' } }
  ];

  for (const s of testSchemas) {
    const res = validateSchema(s);
    console.log(`Schema [${s.data['@type']}]: Status=${res.status}, Errors=${res.errors.length}, Warnings=${res.warnings.length}`);
  }

  console.log('\n✅ ALL RANK MATH EXTENSION TESTS COMPLETED SUCCESSFULLY!');
})();
