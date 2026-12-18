/**
 * Preview-only: send the V2 Christmas announce to one address.
 * Usage: npx tsx scripts/send-v2-christmas-preview.ts <email>
 */
import "dotenv/config";
import {
  sendV2ChristmasAnnounce,
  V2_CHRISTMAS_ANNOUNCE_SUBJECT,
} from "../src/lib/lifecycle-emails/v2-christmas-announce";

const to = process.argv[2]?.trim().toLowerCase();

async function main(): Promise<void> {
  if (!to?.includes("@")) {
    throw new Error("Usage: npx tsx scripts/send-v2-christmas-preview.ts <email>");
  }
  console.log(`Preview → ${to}`);
  console.log(`Subject: ${V2_CHRISTMAS_ANNOUNCE_SUBJECT}`);
  await sendV2ChristmasAnnounce({ to, name: "there" });
  console.log("OK preview sent.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
