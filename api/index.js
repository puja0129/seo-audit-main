/**
 * Vercel Serverless Function Entry Point
 * 
 * Exports the Express app instance so Vercel can run it as a serverless function.
 */
const app = require('../server');

module.exports = app;
