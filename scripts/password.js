import { randomBytes } from 'node:crypto';
import { makePasswordHash } from '../server/auth.js';
const password=randomBytes(18).toString('base64url');
console.log('New admin password (store privately; do not commit):',password);
console.log('ADMIN_PASSWORD_HASH='+await makePasswordHash(password));
