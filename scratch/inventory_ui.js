const fs = require('fs');
const cheerio = require('cheerio');

const html = fs.readFileSync('public/index.html', 'utf8');
const $ = cheerio.load(html);

const buttons = [];
$('button').each((_, el) => {
  const id = $(el).attr('id') || '';
  const cls = $(el).attr('class') || '';
  const onclick = $(el).attr('onclick') || '';
  const type = $(el).attr('type') || 'button';
  const text = $(el).text().trim().replace(/\s+/g, ' ');
  const parentSection = $(el).closest('section').attr('id') || $(el).closest('.auth-page-view').attr('id') || $(el).closest('header').attr('class') || $(el).closest('aside').attr('class') || $(el).closest('.modal-backdrop').attr('id') || 'global';
  buttons.push({ id, cls, onclick, type, text, location: parentSection });
});

const forms = [];
$('form').each((_, el) => {
  const id = $(el).attr('id') || '';
  const onsubmit = $(el).attr('onsubmit') || '';
  const parentSection = $(el).closest('section').attr('id') || $(el).closest('.auth-page-view').attr('id') || $(el).closest('.modal-backdrop').attr('id') || 'global';
  forms.push({ id, onsubmit, location: parentSection });
});

const selects = [];
$('select').each((_, el) => {
  const id = $(el).attr('id') || '';
  const onchange = $(el).attr('onchange') || '';
  const parentSection = $(el).closest('section').attr('id') || $(el).closest('aside').attr('class') || $(el).closest('.modal-backdrop').attr('id') || 'global';
  selects.push({ id, onchange, location: parentSection });
});

const navItems = [];
$('nav .nav-item').each((_, el) => {
  const dataView = $(el).attr('data-view') || '';
  const text = $(el).find('span').first().text().trim();
  const onclick = $(el).attr('onclick') || '';
  navItems.push({ dataView, text, onclick });
});

const sections = [];
$('section.view-section').each((_, el) => {
  sections.push($(el).attr('id'));
});

const modals = [];
$('.modal-backdrop').each((_, el) => {
  modals.push($(el).attr('id'));
});

console.log('=== UI INVENTORY METRICS ===');
console.log('Sections (Views):', sections.length, sections);
console.log('Modals:', modals.length, modals);
console.log('Nav items:', navItems.length);
console.log('Total buttons:', buttons.length);
console.log('Total forms:', forms.length);
console.log('Total selects:', selects.length);

fs.writeFileSync('scratch/ui_inventory_report.json', JSON.stringify({
  sections, modals, navItems, buttons, forms, selects
}, null, 2));

console.log('Saved inventory to scratch/ui_inventory_report.json');
