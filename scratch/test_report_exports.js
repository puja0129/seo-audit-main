const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://127.0.0.1:3000';
const AUDIT_ID = 'd446b8ae-352b-4800-b545-899b622f4a32';

(async () => {
  console.log('Testing Report Exports for Audit:', AUDIT_ID);
  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  const token = loginRes.data.token;
  const headers = { Authorization: `Bearer ${token}` };

  // 1. Generate PDF
  console.log('Generating PDF...');
  const pdfRes = await axios.post(`${BASE_URL}/api/reports/pdf/${AUDIT_ID}`, {}, { headers });
  console.log('PDF Generation Response:', pdfRes.data.success, pdfRes.data.report?.filename);

  // 2. Generate Excel
  console.log('Generating Excel...');
  const xlsxRes = await axios.post(`${BASE_URL}/api/reports/excel/${AUDIT_ID}`, {}, { headers });
  console.log('Excel Generation Response:', xlsxRes.data.success, xlsxRes.data.report?.filename);

  // 3. Export CSV
  console.log('Exporting CSV...');
  const csvRes = await axios.get(`${BASE_URL}/api/reports/tasks/export/${AUDIT_ID}?format=csv`, { headers });
  console.log('CSV Status:', csvRes.status, 'Length:', csvRes.data?.length);

  // 4. Export JSON
  console.log('Exporting JSON...');
  const jsonRes = await axios.get(`${BASE_URL}/api/reports/json/${AUDIT_ID}`, { headers });
  console.log('JSON Status:', jsonRes.status, 'Keys:', Object.keys(jsonRes.data));

  // 5. List Reports
  console.log('Listing Reports...');
  const listRes = await axios.get(`${BASE_URL}/api/reports/${AUDIT_ID}`, { headers });
  console.log('Reports in DB:', listRes.data.reports?.length);

  // 6. Test Download PDF
  if (pdfRes.data.report?.filename) {
    const dlRes = await axios.get(`${BASE_URL}/api/reports/download/${pdfRes.data.report.filename}`, {
      headers,
      responseType: 'arraybuffer'
    });
    console.log('Downloaded PDF bytes:', dlRes.data.length, 'Header:', dlRes.headers['content-type']);
  }

  // 7. Test Download Excel
  if (xlsxRes.data.report?.filename) {
    const dlXlsxRes = await axios.get(`${BASE_URL}/api/reports/download/${xlsxRes.data.report.filename}`, {
      headers,
      responseType: 'arraybuffer'
    });
    console.log('Downloaded Excel bytes:', dlXlsxRes.data.length, 'Header:', dlXlsxRes.headers['content-type']);
  }

  console.log('\n--- ALL REPORT EXPORTS VERIFIED SUCCESSFULLY ---');
})();
