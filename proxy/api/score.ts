import { fail } from '../lib/http';

/** POST /api/score — vérification de signature et classement : implémenté à l'étape J4. */
export function POST(req: Request): Response {
  return fail(req, 501, 'not_implemented_yet');
}
