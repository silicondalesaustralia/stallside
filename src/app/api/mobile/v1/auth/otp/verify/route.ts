import { otpVerifyBody, type OtpVerifyResponse } from "@/contracts/mobile/auth";
import { authorizeEmailOtp } from "@/lib/auth-otp-user";
import { prisma } from "@/lib/prisma";
import { createMobileSession } from "@/lib/mobile/session-token";
import { MOBILE_PRO_REQUIRED } from "@/lib/mobile/require-owner";
import { userIdHasProAccess } from "@/lib/owner-pro-access";
import { mobileError, mobileJson, mobileServerError, readMobileBody } from "@/lib/mobile/http";

/**
 * Pro-only companion app sign-in. Must not call authorizeEmailOtp for unknown
 * emails: that helper creates a free Owner on first use, which skips
 * /signup-complete and never fires StitchStack/Meta/GA lead pixels.
 */
export async function POST(request: Request) {
  const body = await readMobileBody(request, otpVerifyBody);
  if (!body.ok) return body.response;

  try {
    const email = body.data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!existing) {
      return mobileError(
        403,
        "Create your account on vendl.app first. The app is included with Vendl Pro.",
      );
    }

    const user = await authorizeEmailOtp(email, body.data.code);
    if (!user) {
      return mobileError(401, "That code didn't work. Check it or request a new one.");
    }
    if (!(await userIdHasProAccess(user.id))) return mobileError(403, MOBILE_PRO_REQUIRED);

    const { token, expiresAt } = await createMobileSession({
      userId: user.id,
      platform: body.data.platform,
      deviceName: body.data.deviceName,
      appVersion: body.data.appVersion,
    });
    return mobileJson<OtpVerifyResponse>({ token, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    return mobileServerError("Mobile OTP verify failed", error);
  }
}
