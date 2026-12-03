import { NextResponse } from "next/server";
import { processAbandonedCartSequences } from "@/lib/communication/abandoned-cart-send";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "CRON_SECRET missing" }, { status: 500 });
  }

  try {
    const result = await processAbandonedCartSequences();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("Abandoned cart sequence cron failed", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
