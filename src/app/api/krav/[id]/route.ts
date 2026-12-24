import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, erAdminEpost } from "@/lib/auth";
import { hentKrav } from "@/lib/krav/hent";

const idSchema = z.string().regex(/^\d{1,7}$/).transform(Number);

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) {
    return NextResponse.json({ feil: "Ugyldig id" }, { status: 400 });
  }
  try {
    const sesjon = await auth.api.getSession({ headers: await headers() });
    const erAdmin = !!sesjon && erAdminEpost(sesjon.user.email);
    const krav = await hentKrav(parsed.data, erAdmin);
    return NextResponse.json(krav, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ feil: "Kunne ikke hente krav" }, { status: 500 });
  }
}
