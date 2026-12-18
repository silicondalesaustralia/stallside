import { APP_NAME } from "@/lib/constants";
import { HOME_SKOOL_URL } from "@/lib/home-page-copy";
import { appBaseUrl } from "@/lib/app-url";
import {
  ctaButton,
  emailShell,
  escapeHtml,
  jonoFrom,
  JONO_REPLY_TO,
} from "@/lib/lifecycle-emails/html";
import { sendOwnerEmail } from "@/lib/notify-email";

export const V2_CHRISTMAS_ANNOUNCE_SUBJECT =
  "Merry Christmas from Vendl — and welcome to Version 2";

export type V2ChristmasAnnounceInput = {
  to: string;
  name: string;
};

function bodyHtml(name: string): string {
  const base = appBaseUrl();
  const display = escapeHtml(name.trim() || "there");
  return `
    <p>Hi ${display},</p>
    <p>Firstly, I want to wish you and your family a Merry Christmas and a Happy New Year.
    I hope you can take some time with family and friends over the holiday period.</p>
    <p>Secondly, we are so appreciative of your support since ${APP_NAME} launched.</p>
    <p><strong>Today, we have released ${APP_NAME} Version 2.</strong></p>
    <p>When you next log in, you will notice your dashboard has changed, with more features
    available. Your existing store and links continue working as normal. Nothing you rely on
    day to day has been taken away.</p>
    <p>But you now have a wider range of options, including:</p>
    <ul style="padding-left:20px">
      <li style="margin:4px 0"><strong>Web Studio (Pro)</strong> — build a full website, then
      publish when you are ready. Your farmstand shop link keeps working until you publish;
      after that your subdomain or custom domain can go live.</li>
      <li style="margin:4px 0"><strong>Production costing &amp; pricing (Pro)</strong> — work out
      what each product costs to make and set prices with clearer margins.</li>
      <li style="margin:4px 0"><strong>Pre-orders and subscriptions</strong> — sell ahead of a bake
      or harvest, or offer regular boxes (available on Free and Pro).</li>
      <li style="margin:4px 0"><strong>Calendar (Pro)</strong> — pick-ups, pre-orders and posts in
      one place, with optional Google Calendar sync.</li>
      <li style="margin:4px 0"><strong>PayPal checkout (Pro)</strong> — another way for customers to
      pay, alongside Stripe or Square.</li>
      <li style="margin:4px 0"><strong>0% Vendl fee on eligible card sales (Pro)</strong> — payment
      provider fees from Stripe or Square still apply.</li>
      <li style="margin:4px 0"><strong>Email marketing</strong> — branded campaigns and
      newsletters to your customers.</li>
      <li style="margin:4px 0"><strong>Tags &amp; pixels, SEO, product feeds and analytics
      (Pro)</strong> — connect Google Analytics, Search Console, ads and social pixels, improve
      how you show up in search, and share product feeds for Google and ChatGPT shopping.</li>
      <li style="margin:4px 0"><strong>Social tools</strong> — design and video clip tools are
      coming soon; watch the dashboard for when they go live for your account.</li>
      <li style="margin:4px 0"><strong>SMS for pre-orders and subscriptions</strong> — coming soon,
      so you can keep regular customers updated without relying on email alone.</li>
    </ul>
    <p>Also, <strong>all guides are now in our Skool community</strong>. There is a link in your
    dashboard (Guides, and Go To Skool). Sign up once with the same email you use for ${APP_NAME}.
    Skool will be the primary place to reach our team, find how-tos and videos, and join growth
    discussions with other makers. We have significant plans to make this community a place where
    we all grow our businesses together.</p>
    ${ctaButton(`${base}/dashboard`, "Open your dashboard")}
    <p>Or join the community here: <a href="${HOME_SKOOL_URL}" style="color:#2E7D3F">${escapeHtml(HOME_SKOOL_URL.replace(/^https?:\/\//, ""))}</a></p>
    <p>We look forward to helping you grow your business in 2027 and beyond.</p>
    <p>We will continue to monitor and respond to support requests either via email or in Skool,
    in our usual express manner.</p>
    <p>Jono and the team @ ${APP_NAME}</p>
  `;
}

export function renderV2ChristmasAnnounce(name: string): string {
  return emailShell(
    V2_CHRISTMAS_ANNOUNCE_SUBJECT,
    bodyHtml(name),
    "Vendl Version 2 is here — and Merry Christmas from the team.",
  );
}

export async function sendV2ChristmasAnnounce(input: V2ChristmasAnnounceInput): Promise<void> {
  await sendOwnerEmail(input.to, V2_CHRISTMAS_ANNOUNCE_SUBJECT, renderV2ChristmasAnnounce(input.name), {
    from: jonoFrom(),
    replyTo: JONO_REPLY_TO,
    kind: "v2_christmas_announce",
  });
}
