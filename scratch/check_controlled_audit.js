const axios = require('axios');
(async () => {
  const login = await axios.post('http://127.0.0.1:3000/api/auth/login', { usernameOrEmail: 'PUJA', password: process.env.ADMIN_PASSWORD || '' });
  const token = login.data.token;
  const res = await axios.get('http://127.0.0.1:3000/api/audits/a546c9d6-022f-48d0-a8ef-1d154f3dc6b2', {
    headers: { Authorization: 'Bearer ' + token }
  });
  console.log('Status:', res.data.audit?.status);
  console.log('Stage:', res.data.audit?.current_stage);
  console.log('Discovered:', res.data.audit?.pages_discovered);
  console.log('Analyzed:', res.data.audit?.pages_analyzed);
  console.log('Issues total:', res.data.issuesCount?.total);
  console.log('Scores:', {
    overall: res.data.audit?.overall_score,
    technical: res.data.audit?.technical_score,
    onpage: res.data.audit?.onpage_score,
    content: res.data.audit?.content_score
  });
})();
