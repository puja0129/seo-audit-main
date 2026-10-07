const { getDB } = require('../database/init');
const db = getDB();
const images = db.prepare('SELECT id, audit_id, src, alt, width, height, format FROM page_images LIMIT 10').all();
console.log('Total images in DB:', db.prepare('SELECT COUNT(*) as cnt FROM page_images').get().cnt);
console.log('Sample images:', images);
