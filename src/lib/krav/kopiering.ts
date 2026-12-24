"use server";

import { headers } from "next/headers";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { z } from "zod";
import { db } from "@/db";
import {
  egenskapskrav,
  kommentarkopiering,
  kopiertKommentar,
  kravhendelse,
} from "@/db/schema";
import { auth, erAdminEpost } from "@/lib/auth";
import { BESKRIVELSE_MAKS } from "@/lib/krav/endring";
import { erRedigerbar } from "@/lib/krav/standard";
import type { Kopimal } from "@/lib/krav/typer";
import { hentEgenskapsregister, hentVegobjekttype, registerNokkel } from "@/lib/nvdb/client";

type Resultat<T = undefined> = { ok: true; data: T } | { ok: false; feil: string };
type Sporringer = [BatchItem<"pg">, ...BatchItem<"pg">[]];

const id = z.number().int().positive().max(9_999_999);
const kildeSchema = z.strictObject({ vegobjekttypeId: id, egenskapstypeId: id });
const kopierSchema = z.strictObject({
  vegobjekttypeId: id,
  egenskapstypeId: id,
  mal: z.array(id).min(1).max(1000),
});
const kopieringIdSchema = z.number().int().positive().max(2_147_483_647);
const endreSchema = z.strictObject({
  kopieringId: kopieringIdSchema,
  tekst: z
    .string()
    .transform((s) => s.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().min(1).max(BESKRIVELSE_MAKS)),
});
const angreSchema = z.strictObject({ kopieringId: kopieringIdSchema });
const fjernSchema = z.strictObject({ kopieringId: kopieringIdSchema, vegobjekttypeId: id });

async function adminId() {
  const sesjon = await auth.api.getSession({ headers: await headers() });
  if (!sesjon || !erAdminEpost(sesjon.user.email)) return null;
  return sesjon.user.id;
}

function hendelse(vegobjekttypeId: number, beskrivelse: string, brukerId: string) {
  return db.insert(kravhendelse).values({
    vegobjekttypeId,
    beskrivelse: beskrivelse.slice(0, 300),
    utfortAv: brukerId,
  });
}

async function finnKildeOgMal(vegobjekttypeId: number, egenskapstypeId: number) {
  const type = await hentVegobjekttype(vegobjekttypeId);
  const egenskap = type.egenskapstyper.find((e) => e.id === egenskapstypeId);
  if (!egenskap || !erRedigerbar(egenskap)) return null;

  const [egen] = await db
    .select({ beskrivelse: egenskapskrav.beskrivelse })
    .from(egenskapskrav)
    .where(
      and(
        eq(egenskapskrav.vegobjekttypeId, vegobjekttypeId),
        eq(egenskapskrav.egenskapstypeId, egenskapstypeId),
      ),
    )
    .limit(1);
  const tekst = egen?.beskrivelse?.trim();
  if (!tekst) return null;

  const register = await hentEgenskapsregister();
  const treff = (register[registerNokkel(egenskap.navn, egenskap.egenskapstype)] ?? []).filter(
    (t) => t.vegobjekttypeId !== vegobjekttypeId,
  );

  return { type, egenskap, tekst, treff };
}

async function vurderMal(
  treff: { vegobjekttypeId: number; vegobjekttypeNavn: string; egenskapstypeId: number }[],
  tekst: string,
): Promise<Kopimal[]> {
  if (treff.length === 0) return [];
  const ider = treff.map((t) => t.vegobjekttypeId);

  const [egne, kopier] = await Promise.all([
    db
      .select({
        vegobjekttypeId: egenskapskrav.vegobjekttypeId,
        egenskapstypeId: egenskapskrav.egenskapstypeId,
        beskrivelse: egenskapskrav.beskrivelse,
      })
      .from(egenskapskrav)
      .where(inArray(egenskapskrav.vegobjekttypeId, ider)),
    db
      .select({
        vegobjekttypeId: kopiertKommentar.vegobjekttypeId,
        egenskapstypeId: kopiertKommentar.egenskapstypeId,
        tekst: kommentarkopiering.tekst,
      })
      .from(kopiertKommentar)
      .innerJoin(kommentarkopiering, eq(kopiertKommentar.kopieringId, kommentarkopiering.id))
      .where(inArray(kopiertKommentar.vegobjekttypeId, ider)),
  ]);

  const vurderte = new Set(egne.map((e) => e.vegobjekttypeId));

  return treff
    .map((t) => {
      const egen = egne.find(
        (e) => e.vegobjekttypeId === t.vegobjekttypeId && e.egenskapstypeId === t.egenskapstypeId,
      );
      const kopierHer = kopier.filter(
        (k) => k.vegobjekttypeId === t.vegobjekttypeId && k.egenskapstypeId === t.egenskapstypeId,
      );
      const egenTekst = egen?.beskrivelse?.trim() ?? "";
      return {
        ...t,
        harKommentar: egenTekst.length > 0 || kopierHer.length > 0,
        harSammeKommentar: egenTekst === tekst || kopierHer.some((k) => k.tekst.trim() === tekst),
        vurdert: vurderte.has(t.vegobjekttypeId),
      };
    })
    .sort((a, b) => a.vegobjekttypeNavn.localeCompare(b.vegobjekttypeNavn, "nb"));
}

export async function hentKopimal(input: unknown): Promise<Resultat<Kopimal[]>> {
  if (!(await adminId())) return { ok: false, feil: "Du må være innlogget som admin." };
  const parsed = kildeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, feil: "Ugyldige data." };

  try {
    const kilde = await finnKildeOgMal(parsed.data.vegobjekttypeId, parsed.data.egenskapstypeId);
    if (!kilde) return { ok: false, feil: "Egenskapen har ingen kommentar å kopiere." };
    return { ok: true, data: await vurderMal(kilde.treff, kilde.tekst) };
  } catch (error) {
    console.error(error);
    return { ok: false, feil: "Kunne ikke finne objekter med samme egenskap." };
  }
}

export async function kopierKommentar(input: unknown): Promise<Resultat<{ antall: number }>> {
  const brukerId = await adminId();
  if (!brukerId) return { ok: false, feil: "Du må være innlogget som admin." };
  const parsed = kopierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, feil: "Ugyldige data." };
  const { vegobjekttypeId, egenskapstypeId } = parsed.data;

  try {
    const kilde = await finnKildeOgMal(vegobjekttypeId, egenskapstypeId);
    if (!kilde) return { ok: false, feil: "Egenskapen har ingen kommentar å kopiere." };

    const valgt = new Set(parsed.data.mal);
    const mal = (await vurderMal(kilde.treff, kilde.tekst)).filter(
      (m) => valgt.has(m.vegobjekttypeId) && !m.harSammeKommentar,
    );
    if (mal.length === 0) return { ok: false, feil: "Ingen av objektene kan få kommentaren." };

    const [kopiering] = await db
      .insert(kommentarkopiering)
      .values({
        kildeVegobjekttypeId: vegobjekttypeId,
        kildeEgenskapstypeId: egenskapstypeId,
        egenskapNavn: kilde.egenskap.navn,
        tekst: kilde.tekst,
        utfortAv: brukerId,
      })
      .returning({ id: kommentarkopiering.id });

    try {
      const sporringer: Sporringer = [
        db.insert(kopiertKommentar).values(
          mal.map((m) => ({
            kopieringId: kopiering.id,
            vegobjekttypeId: m.vegobjekttypeId,
            egenskapstypeId: m.egenskapstypeId,
          })),
        ),
        hendelse(
          vegobjekttypeId,
          `Admin kopierte kommentaren på «${kilde.egenskap.navn}» til ${mal.length} andre objekter`,
          brukerId,
        ),
        ...mal.map((m) =>
          hendelse(
            m.vegobjekttypeId,
            `Admin la til kopiert kommentar på «${kilde.egenskap.navn}» (fra ${kilde.type.navn})`,
            brukerId,
          ),
        ),
      ];
      await db.batch(sporringer);
    } catch (error) {
      await db.delete(kommentarkopiering).where(eq(kommentarkopiering.id, kopiering.id));
      throw error;
    }

    return { ok: true, data: { antall: mal.length } };
  } catch (error) {
    console.error(error);
    return { ok: false, feil: "Kunne ikke kopiere kommentaren. Prøv igjen." };
  }
}

async function hentKopiering(kopieringId: number) {
  const [kopiering] = await db
    .select()
    .from(kommentarkopiering)
    .where(eq(kommentarkopiering.id, kopieringId))
    .limit(1);
  if (!kopiering) return null;
  const mal = await db
    .select({ vegobjekttypeId: kopiertKommentar.vegobjekttypeId })
    .from(kopiertKommentar)
    .where(eq(kopiertKommentar.kopieringId, kopieringId));
  const kilde = await hentVegobjekttype(kopiering.kildeVegobjekttypeId);
  return { kopiering, mal: mal.map((m) => m.vegobjekttypeId), kildeNavn: kilde.navn };
}

export async function endreKopiering(input: unknown): Promise<Resultat> {
  const brukerId = await adminId();
  if (!brukerId) return { ok: false, feil: "Du må være innlogget som admin." };
  const parsed = endreSchema.safeParse(input);
  if (!parsed.success) return { ok: false, feil: "Ugyldig tekst." };

  try {
    const funnet = await hentKopiering(parsed.data.kopieringId);
    if (!funnet) return { ok: false, feil: "Fant ikke kopieringen." };
    const { kopiering, mal, kildeNavn } = funnet;
    if (kopiering.tekst === parsed.data.tekst) return { ok: true, data: undefined };

    await db.batch([
      db
        .update(kommentarkopiering)
        .set({ tekst: parsed.data.tekst, oppdatert: sql`now()`, utfortAv: brukerId })
        .where(eq(kommentarkopiering.id, kopiering.id)),
      hendelse(
        kopiering.kildeVegobjekttypeId,
        `Admin endret den kopierte kommentaren på «${kopiering.egenskapNavn}» (${mal.length} objekter)`,
        brukerId,
      ),
      ...mal.map((m) =>
        hendelse(
          m,
          `Admin endret kopiert kommentar på «${kopiering.egenskapNavn}» (fra ${kildeNavn})`,
          brukerId,
        ),
      ),
    ] as Sporringer);
    return { ok: true, data: undefined };
  } catch (error) {
    console.error(error);
    return { ok: false, feil: "Kunne ikke lagre endringen. Prøv igjen." };
  }
}

export async function angreKopiering(input: unknown): Promise<Resultat> {
  const brukerId = await adminId();
  if (!brukerId) return { ok: false, feil: "Du må være innlogget som admin." };
  const parsed = angreSchema.safeParse(input);
  if (!parsed.success) return { ok: false, feil: "Ugyldige data." };

  try {
    const funnet = await hentKopiering(parsed.data.kopieringId);
    if (!funnet) return { ok: false, feil: "Fant ikke kopieringen." };
    const { kopiering, mal, kildeNavn } = funnet;

    await db.batch([
      db.delete(kommentarkopiering).where(eq(kommentarkopiering.id, kopiering.id)),
      hendelse(
        kopiering.kildeVegobjekttypeId,
        `Admin angret kopieringen av kommentaren på «${kopiering.egenskapNavn}» (${mal.length} objekter)`,
        brukerId,
      ),
      ...mal.map((m) =>
        hendelse(
          m,
          `Admin fjernet kopiert kommentar på «${kopiering.egenskapNavn}» (fra ${kildeNavn}, angret)`,
          brukerId,
        ),
      ),
    ] as Sporringer);
    return { ok: true, data: undefined };
  } catch (error) {
    console.error(error);
    return { ok: false, feil: "Kunne ikke angre. Prøv igjen." };
  }
}

export async function fjernKopi(input: unknown): Promise<Resultat> {
  const brukerId = await adminId();
  if (!brukerId) return { ok: false, feil: "Du må være innlogget som admin." };
  const parsed = fjernSchema.safeParse(input);
  if (!parsed.success) return { ok: false, feil: "Ugyldige data." };

  try {
    const funnet = await hentKopiering(parsed.data.kopieringId);
    if (!funnet || !funnet.mal.includes(parsed.data.vegobjekttypeId)) {
      return { ok: false, feil: "Fant ikke den kopierte kommentaren." };
    }
    const { kopiering, kildeNavn } = funnet;

    await db.batch([
      db
        .delete(kopiertKommentar)
        .where(
          and(
            eq(kopiertKommentar.kopieringId, kopiering.id),
            eq(kopiertKommentar.vegobjekttypeId, parsed.data.vegobjekttypeId),
          ),
        ),
      hendelse(
        parsed.data.vegobjekttypeId,
        `Admin fjernet kopiert kommentar på «${kopiering.egenskapNavn}» (fra ${kildeNavn})`,
        brukerId,
      ),
    ] as Sporringer);

    const [{ igjen }] = await db
      .select({ igjen: count() })
      .from(kopiertKommentar)
      .where(eq(kopiertKommentar.kopieringId, kopiering.id));
    if (igjen === 0) {
      await db.delete(kommentarkopiering).where(eq(kommentarkopiering.id, kopiering.id));
    }

    return { ok: true, data: undefined };
  } catch (error) {
    console.error(error);
    return { ok: false, feil: "Kunne ikke fjerne kommentaren. Prøv igjen." };
  }
}
