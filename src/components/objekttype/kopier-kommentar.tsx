"use client";

import { useState } from "react";
import { Copy, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { BeskrivelseRedigerer } from "@/components/objekttype/beskrivelse-redigerer";
import { useKopimal, useKopiering } from "@/hooks/use-kopiering";
import { formaterDato } from "@/lib/dato";
import type { Kommentarkopiering } from "@/lib/krav/typer";

interface Props {
  vegobjekttypeId: number;
  egenskapstypeId: number;
  egenskapNavn: string;
  harEgenKommentar: boolean;
  kopieringer: Kommentarkopiering[];
}

function Malliste({
  vegobjekttypeId,
  egenskapstypeId,
  onFerdig,
}: {
  vegobjekttypeId: number;
  egenskapstypeId: number;
  onFerdig: (antall: number) => void;
}) {
  const mal = useKopimal(vegobjekttypeId, egenskapstypeId, true);
  const { kopier } = useKopiering();
  const [fravalgt, setFravalgt] = useState<Set<number>>(new Set());

  if (mal.isPending) return <Skeleton className="h-24 w-full" />;
  if (mal.isError) return <span className="text-sm text-destructive">{mal.error.message}</span>;
  if (mal.data.length === 0) {
    return (
      <span className="text-sm text-muted-foreground">
        Ingen andre objekter har en egenskap med samme navn og type.
      </span>
    );
  }

  const mulige = mal.data.filter((m) => !m.harSammeKommentar);
  const valgte = mulige.filter((m) => !fravalgt.has(m.vegobjekttypeId));
  const alleValgt = valgte.length === mulige.length;

  function veksle(id: number) {
    setFravalgt((forrige) => {
      const neste = new Set(forrige);
      if (neste.has(id)) neste.delete(id);
      else neste.add(id);
      return neste;
    });
  }

  return (
    <span className="flex flex-col gap-2">
      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {mal.data.length} objekter har samme egenskap. Fjern avkryssingen der kommentaren ikke
          passer.
        </span>
        {mulige.length > 0 && (
          <Button
            variant="link"
            size="sm"
            className="h-auto shrink-0 p-0 text-xs"
            onClick={() =>
              setFravalgt(alleValgt ? new Set(mulige.map((m) => m.vegobjekttypeId)) : new Set())
            }
          >
            {alleValgt ? "Fjern alle" : "Velg alle"}
          </Button>
        )}
      </span>
      <ul className="flex max-h-72 flex-col overflow-y-auto rounded-md border">
        {mal.data.map((m, i) => {
          const feltId = `kopimal-${egenskapstypeId}-${m.vegobjekttypeId}`;
          return (
            <li key={m.vegobjekttypeId} className="flex flex-col">
              {i > 0 && <Separator />}
              <label
                htmlFor={feltId}
                className="flex cursor-pointer items-start gap-2 px-3 py-2 text-sm has-disabled:cursor-default has-disabled:opacity-60"
              >
                <Checkbox
                  id={feltId}
                  className="mt-0.5"
                  disabled={m.harSammeKommentar}
                  checked={!m.harSammeKommentar && !fravalgt.has(m.vegobjekttypeId)}
                  onCheckedChange={() => veksle(m.vegobjekttypeId)}
                />
                <span className="flex flex-col">
                  <span>
                    {m.vegobjekttypeNavn}{" "}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      ({m.vegobjekttypeId})
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {m.harSammeKommentar
                      ? "Har allerede denne kommentaren"
                      : m.harKommentar
                        ? "Legges til under eksisterende kommentar"
                        : "Har ingen kommentar ennå"}
                    {!m.harSammeKommentar && !m.vurdert && ". Vises når objektet er gjennomgått"}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {kopier.isError && <span className="text-sm text-destructive">{kopier.error.message}</span>}
      <span className="flex justify-end">
        <Button
          size="sm"
          disabled={valgte.length === 0 || kopier.isPending}
          title="Kopier kommentaren til de valgte objektene"
          onClick={() =>
            kopier.mutate(
              {
                vegobjekttypeId,
                egenskapstypeId,
                mal: valgte.map((m) => m.vegobjekttypeId),
              },
              { onSuccess: (svar) => onFerdig(svar.antall) },
            )
          }
        >
          <Copy />
          {kopier.isPending ? "Kopierer..." : `Kopier til ${valgte.length} objekter`}
        </Button>
      </span>
    </span>
  );
}

export function KopierKommentar({
  vegobjekttypeId,
  egenskapstypeId,
  egenskapNavn,
  harEgenKommentar,
  kopieringer,
}: Props) {
  const [apen, setApen] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const [bekreftAngre, setBekreftAngre] = useState<number | null>(null);
  const { endre, angre } = useKopiering();

  if (!harEgenKommentar && kopieringer.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Kopier til andre objekter</h3>

      {harEgenKommentar && !apen && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          title={`Kopier kommentaren på ${egenskapNavn} til andre objekter med samme egenskap`}
          onClick={() => {
            setMelding(null);
            setApen(true);
          }}
        >
          <Copy />
          Kopier kommentaren til andre objekter…
        </Button>
      )}

      {apen && (
        <>
          <Malliste
            vegobjekttypeId={vegobjekttypeId}
            egenskapstypeId={egenskapstypeId}
            onFerdig={(antall) => {
              setApen(false);
              setMelding(`Kommentaren er kopiert til ${antall} objekter.`);
            }}
          />
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setApen(false)}>
            Avbryt
          </Button>
        </>
      )}

      {melding && <span className="text-sm text-muted-foreground">{melding}</span>}

      {kopieringer.length > 0 && (
        <ul className="flex flex-col gap-3">
          {kopieringer.map((k) => (
            <li key={k.id} className="flex flex-col gap-1 rounded-md border p-3">
              <span className="text-xs text-muted-foreground">
                Kopiert til {k.antall} objekter {formaterDato(k.opprettet)}
              </span>
              <BeskrivelseRedigerer
                verdi={k.tekst}
                navn={egenskapNavn}
                kanRedigere
                onLagre={async (tekst) => {
                  await endre.mutateAsync({ kopieringId: k.id, tekst });
                }}
              />
              <span className="flex flex-wrap items-center gap-2">
                {bekreftAngre === k.id ? (
                  <>
                    <span className="text-xs">
                      Fjerne kommentaren fra alle {k.antall} objektene?
                    </span>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={angre.isPending}
                      onClick={() =>
                        angre.mutate(k.id, { onSettled: () => setBekreftAngre(null) })
                      }
                    >
                      {angre.isPending ? "Angrer..." : "Ja, angre"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setBekreftAngre(null)}>
                      Nei
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-2 text-muted-foreground"
                    title="Fjern denne kopierte kommentaren fra alle objektene den ble kopiert til"
                    onClick={() => setBekreftAngre(k.id)}
                  >
                    <Undo2 />
                    Angre kopieringen
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {angre.isError && <span className="text-sm text-destructive">{angre.error.message}</span>}
    </section>
  );
}
