// The populations the app suggests for given cuts, from the code of the app itself.
//   node evals/populations.mjs input.json      prints them as JSON
import fs from 'fs';
import { startTree, forR } from '../app/www/js/gates.js';

const { session, scales } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
console.log(JSON.stringify(forR(startTree(session, scales))));
