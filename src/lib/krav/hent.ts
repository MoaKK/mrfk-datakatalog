import "server-only";
import { count, desc, eq, max } from "drizzle-orm";
import { db } from "@/db";
import {
  egenskapskrav,
  kommentarkopiering,
  kopiertKommentar,
  kravhendelse,
  objekttypekrav,
} from "@/db/schema";
import { hentSokeindeks } from "@/lib/nvdb/client";
import type { Kravdata } from "@/lib/krav/typer";

export async function hentKrav(vegobjekttypeId: number, erAdmin = false): Promise<Kravdata> {
  const [egenskaper, objekt, logg, kopier, kopieringer] = await Promise.all([
    db
      .select({
        egenskapstypeId: egenskapskrav.egenskapstypeId,
        kreves: egenskapskrav.kreves,
        beskrivelse: egenskapskrav.beskrivelse,
        oppdatert: egenskapskrav.oppdatert,
      })
      .from(egenskapskrav)
      .where(eq(egenskapskrav.vegobjekttypeId, vegobjekttypeId)),
    db
      .select({
        fkb: objekttypekrav.fkb,
        fkbKommentar: objekttypekrav.fkbKommentar,
        tilleggsinformasjon: objekttypekrav.tilleggsinformasjon,
        elektro: objekttypekrav.elektro,
        oppdatert: objekttypekrav.oppdatert,
      })
      .from(objekttypekrav)
      .where(eq(objekttypekrav.vegobjekttypeId, vegobjekttypeId))
      .limit(1),
    db
      .select({ antall: count(), sist: max(kravhendelse.tidspunkt) })
      .from(kravhendelse)
      .where(eq(kravhendelse.vegobjekttypeId, vegobjekttypeId)),
    db
      .select({
        kopieringId: kopiertKommentar.kopieringId,
        egenskapstypeId: kopiertKommentar.egenskapstypeId,
        tekst: kommentarkopiering.tekst,
        kildeVegobjekttypeId: kommentarkopiering.kildeVegobjekttypeId,
      })
      .from(kopiertKommentar)
      .innerJoin(kommentarkopiering, eq(kopiertKommentar.kopieringId, kommentarkopiering.id))
      .where(eq(kopiertKommentar.vegobjekttypeId, vegobjekttypeId))
      .orderBy(kommentarkopiering.opprettet),
    erAdmin
      ? db
          .select({
            id: kommentarkopiering.id,
            egenskapstypeId: kommentarkopiering.kildeEgenskapstypeId,
            tekst: kommentarkopiering.tekst,
            opprettet: kommentarkopiering.opprettet,
            antall: count(kopiertKommentar.vegobjekttypeId),
          })
          .from(kommentarkopiering)
          .leftJoin(kopiertKommentar, eq(kopiertKommentar.kopieringId, kommentarkopiering.id))
          .where(eq(kommentarkopiering.kildeVegobjekttypeId, vegobjekttypeId))
          .groupBy(kommentarkopiering.id)
          .orderBy(desc(kommentarkopiering.opprettet))
      : Promise.resolve([]),
  ]);

  const vurdert = egenskaper.length > 0;
  const navn =
    kopier.length > 0 ? new Map((await hentSokeindeks()).map((t) => [t.id, t.navn])) : null;

  const tidspunkter = [
    ...egenskaper.map((e) => e.oppdatert.getTime()),
    ...objekt.map((o) => o.oppdatert.getTime()),
    ...(logg[0]?.sist ? [new Date(logg[0].sist).getTime()] : []),
  ];

  return {
    fkb: objekt[0]?.fkb ?? false,
    fkbKommentar: objekt[0]?.fkbKommentar ?? null,
    tilleggsinformasjon: objekt[0]?.tilleggsinformasjon ?? null,
    elektro: objekt[0]?.elektro ?? false,
    egenskaper: Object.fromEntries(
      egenskaper.map((e) => [String(e.egenskapstypeId), { kreves: e.kreves, beskrivelse: e.beskrivelse }]),
    ),
    vurdert,
    sistRevidert: tidspunkter.length > 0 ? new Date(Math.max(...tidspunkter)).toISOString() : null,
    antallHendelser: Number(logg[0]?.antall ?? 0),
    kopier:
      vurdert || erAdmin
        ? kopier.map((k) => ({
            ...k,
            kildeNavn: navn?.get(k.kildeVegobjekttypeId) ?? `Objekt ${k.kildeVegobjekttypeId}`,
          }))
        : [],
    kopieringer: kopieringer.map((k) => ({
      id: k.id,
      egenskapstypeId: k.egenskapstypeId,
      tekst: k.tekst,
      antall: Number(k.antall),
      opprettet: k.opprettet.toISOString(),
    })),
  };
}
