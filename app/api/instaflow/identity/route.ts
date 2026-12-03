import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedUserEmail } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { AccountModel } from "@/lib/models";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const email = await getAuthenticatedUserEmail();
    if (!email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const secret = process.env.INSTAFLOW_WIDGET_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: "InstaFlow secret not configured" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();
    const account = await AccountModel.findOne(
      { email },
      { name: 1, email: 1 }
    ).lean();

    if (!account) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const normalizedEmail = (
      typeof account.email === "string" && account.email.trim()
        ? account.email
        : email
    )
      .trim()
      .toLowerCase();

    const name =
      typeof account.name === "string" && account.name.trim()
        ? account.name.trim()
        : normalizedEmail.split("@")[0] || "User";

    const hash = crypto
      .createHmac("sha256", secret)
      .update(normalizedEmail)
      .digest("hex");

    return NextResponse.json(
      { name, email: normalizedEmail, hash },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
