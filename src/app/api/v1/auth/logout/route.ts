import {
  apiSuccess,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { revokeCurrentSession } from "@/lib/security/session";

export async function POST() {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  await revokeCurrentSession();
  return apiSuccess({ loggedOut: true });
}
