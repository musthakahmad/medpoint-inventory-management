import { handleMsg91Session } from '../_lib/msg91-session.js';

export default async function msg91Session(req, res) {
  return handleMsg91Session(req, res);
}
