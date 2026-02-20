/**
 * Load .env before any other application code.
 * Must be the first import in app.js so process.env is set before routes/controllers load.
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });
