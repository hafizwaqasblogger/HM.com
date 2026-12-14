import { getPublicAiStatusForUser } from "@/lib/ai/provider";
import { apiSuccess } from "@/lib/http/api-helpers";
import { getAuthenticatedUser } from "@/lib/security/session";

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return apiSuccess({ user: null, aiStatus: null });
  }
  const aiStatus = await getPublicAiStatusForUser(user.id);
  return apiSuccess({ user, aiStatus });
}
