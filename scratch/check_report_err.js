const { generatePDFReport } = require('../services/reportService');

async function test() {
  try {
    const res = await generatePDFReport('4076afb2-5280-4e27-a41b-d1e14a5f9cf8');
    console.log('Result:', res.filename);
  } catch (e) {
    console.error('Error:', e.message);
  }
}

test();
