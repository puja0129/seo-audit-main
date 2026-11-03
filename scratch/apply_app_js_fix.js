const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'public', 'js', 'app.js');
let content = fs.readFileSync(filePath, 'utf8');

// Target 1: Overview status pill, score, and indexable cards
const target1 = `    const ovPill = document.getElementById('overviewAuditStatusPill');
    if (ovPill) {
      const isComplete = audit.status === 'completed' || audit.status === 'partial';
      ovPill.textContent = (audit.status === 'partial' ? 'Completed (Sample)' : (audit.status || 'Active')).toUpperCase();
      ovPill.className = 'pill ' + (isComplete ? 'badge-low' : (audit.status === 'failed' ? 'badge-critical' : 'badge-high'));
      if (isComplete) {
        setOverlayStage(9, 'Audit Complete — All 8 Stages Verified', 'COMPLETE');
      }
    }

    // Update Overview Cards
    const scoreVal = audit.overall_score || 0;
    const scoreValEl = document.getElementById('overviewScoreVal');
    if (scoreValEl) scoreValEl.textContent = scoreVal;
    const scoreRingEl = document.getElementById('overviewScoreRing');
    if (scoreRingEl) scoreRingEl.style.setProperty('--score', scoreVal);

    const scoreStatus = scoreVal >= 85 ? 'Excellent Health' : (scoreVal >= 70 ? 'Good / Needs Optimization' : 'Critical Flaws Present');
    const scoreStatusEl = document.getElementById('overviewScoreStatus');
    if (scoreStatusEl) scoreStatusEl.textContent = scoreStatus;

    const pagesCountEl = document.getElementById('overviewPagesCount');
    if (pagesCountEl) pagesCountEl.textContent = audit.pages_analyzed || audit.pages_discovered || 0;
    const indexableEl = document.getElementById('overviewIndexablePages');
    if (indexableEl) {
      const indexableCount = audit.indexable_pages_count != null ? audit.indexable_pages_count : (audit.pages_analyzed || 0);
      const totalPages = audit.pages_analyzed || audit.pages_discovered || 0;
      indexableEl.textContent = \`\${indexableCount} of \${totalPages} Indexable\`;
    }`;

const replacement1 = `    const ovPill = document.getElementById('overviewAuditStatusPill');
    const isComplete = audit.status === 'completed' || audit.status === 'partial' || audit.status === 'blocked';
    if (ovPill) {
      let pillText = (audit.status || 'Active').toUpperCase();
      let pillClass = 'badge-high';
      if (audit.status === 'blocked') {
        pillText = 'BLOCKED (ACCESS RESTRICTED)';
        pillClass = 'badge-critical';
      } else if (audit.status === 'partial') {
        pillText = 'PARTIAL (PROVISIONAL)';
        pillClass = 'badge-high';
      } else if (audit.status === 'completed') {
        pillText = 'COMPLETED';
        pillClass = 'badge-low';
      } else if (audit.status === 'failed') {
        pillText = 'FAILED';
        pillClass = 'badge-critical';
      }
      ovPill.textContent = pillText;
      ovPill.className = 'pill ' + pillClass;
      if (isComplete) {
        setOverlayStage(9, audit.status === 'blocked' ? 'Audit Finished — Crawl Blocked by Target' : 'Audit Complete — All Stages Finished', 'COMPLETE');
      }
    }

    // Update Overview Cards
    const isScoreUnavailable = (audit.overall_score == null || audit.score_status === 'unavailable');
    const scoreVal = isScoreUnavailable ? '--' : audit.overall_score;
    const scoreValEl = document.getElementById('overviewScoreVal');
    if (scoreValEl) scoreValEl.textContent = scoreVal;
    const scoreRingEl = document.getElementById('overviewScoreRing');
    if (scoreRingEl) scoreRingEl.style.setProperty('--score', isScoreUnavailable ? 0 : audit.overall_score);

    let scoreStatus = 'Score Unavailable (Insufficient Data)';
    if (!isScoreUnavailable) {
      scoreStatus = audit.overall_score >= 85 ? 'Excellent Health' : (audit.overall_score >= 70 ? 'Good / Needs Optimization' : 'Critical Flaws Present');
      if (audit.status === 'partial' || audit.score_status === 'provisional') {
        scoreStatus += ' (Provisional Sample)';
      }
    } else if (audit.status === 'blocked') {
      scoreStatus = 'Score Unavailable (Crawl Blocked by Target)';
    }
    const scoreStatusEl = document.getElementById('overviewScoreStatus');
    if (scoreStatusEl) scoreStatusEl.textContent = scoreStatus;

    const pagesCountEl = document.getElementById('overviewPagesCount');
    if (pagesCountEl) pagesCountEl.textContent = audit.pages_analyzed || audit.pages_discovered || 0;
    const indexableEl = document.getElementById('overviewIndexablePages');
    if (indexableEl) {
      const indexableCount = audit.indexable_pages_count != null ? audit.indexable_pages_count : 0;
      const totalPages = audit.pages_analyzed || audit.pages_discovered || 0;
      if (isScoreUnavailable && indexableCount === 0) {
        indexableEl.textContent = \`0 of \${totalPages} (Unverified / Blocked)\`;
      } else {
        indexableEl.textContent = \`\${indexableCount} of \${totalPages} Indexable\`;
      }
    }`;

// Target 2: Report badge
const target2 = `badgeEl.textContent = (audit.status === 'completed' || audit.status === 'partial') ? 'Ready' : (audit.status || 'Active');`;
const replacement2 = `badgeEl.textContent = (audit.status === 'completed' || audit.status === 'partial' || audit.status === 'blocked') ? 'Ready' : (audit.status || 'Active');`;

// Target 3: Poll status
const target3 = `} else if (p.status === 'completed' || p.status === 'partial') {`;
const replacement3 = `} else if (p.status === 'completed' || p.status === 'partial' || p.status === 'blocked') {`;

// Target 4: Status badge in list
const target4 = `const isCompleted = (a.status || '').toLowerCase() === 'completed';`;
const replacement4 = `const isCompleted = (a.status || '').toLowerCase() === 'completed';
          const isBlocked = (a.status || '').toLowerCase() === 'blocked';`;

// Normalize line endings
const normContent = content.replace(/\r\n/g, '\n');
const normT1 = target1.replace(/\r\n/g, '\n');
const normR1 = replacement1.replace(/\r\n/g, '\n');
const normT2 = target2.replace(/\r\n/g, '\n');
const normR2 = replacement2.replace(/\r\n/g, '\n');
const normT3 = target3.replace(/\r\n/g, '\n');
const normR3 = replacement3.replace(/\r\n/g, '\n');

if (!normContent.includes(normT1)) {
  console.error('Target 1 not found in app.js');
  process.exit(1);
}
if (!normContent.includes(normT2)) {
  console.error('Target 2 not found in app.js');
  process.exit(1);
}
if (!normContent.includes(normT3)) {
  console.error('Target 3 not found in app.js');
  process.exit(1);
}

let updated = normContent.replace(normT1, normR1);
updated = updated.replace(normT2, normR2);
updated = updated.replace(normT3, normR3);

const finalContent = content.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated;
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log('Successfully updated public/js/app.js');

