const { getDB } = require('../database/init');
const db = getDB();
const pages = db.prepare('SELECT url, http_status, redirect_hops, redirect_chain FROM audit_pages WHERE redirect_hops > 0').all();
console.log('Pages with redirect_hops > 0:', pages.length);
pages.slice(0, 5).forEach(p => console.log(p.url, 'status:', p.http_status, 'hops:', p.redirect_hops, 'chain:', p.redirect_chain));

const p302 = db.prepare('SELECT url, http_status, redirect_hops, redirect_chain FROM audit_pages WHERE http_status = 302').all();
console.log('Pages with http_status = 302:', p302.length);
