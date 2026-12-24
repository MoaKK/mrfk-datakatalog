"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { UtvidbarTekst } from "@/components/objekttype/utvidbar-tekst";
import { useKopiering } from "@/hooks/use-kopiering";
import type { KopiertKommentar } from "@/lib/krav/typer";

interface Props {
  kopier: KopiertKommentar[];
  vegobjekttypeId: number;
  kanRedigere: boolean;
  vurdert: boolean;
}

export function KopierteKommentarer({ kopier, vegobjekttypeId, kanRedigere, vurdert }: Props) {
  const { fjern } = useKopiering();
  if (kopier.length === 0) return null;

  return (
    <ul className="mt-2 flex flex-col gap-2">
      {kopier.map((k) => (
        <li key={k.kopieringId} className="flex flex-col gap-0.5 border-l-2 pl-2">
          <UtvidbarTekst tekst={k.tekst} hva="den kopierte kommentaren" />
          {kanRedigere && (
            <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span>
                Kopiert fra{" "}
                <Link
                  href={`/objekt/${k.kildeVegobjekttypeId}`}
                  title={`Gå til ${k.kildeNavn}, der kommentaren ble kopiert fra`}
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  {k.kildeNavn}
                </Link>
              </span>
              {!vurdert && (
                <span title="Andre ser ikke kopierte kommentarer før objektet er gjennomgått">
                  (vises for andre når objektet er gjennomgått)
                </span>
              )}
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs text-destructive"
                title="Fjern den kopierte kommentaren fra dette objektet"
                disabled={fjern.isPending}
                onClick={() => fjern.mutate({ kopieringId: k.kopieringId, vegobjekttypeId })}
              >
                Fjern
              </Button>
            </span>
          )}
        </li>
      ))}
      {fjern.isError && <li className="text-xs text-destructive">{fjern.error.message}</li>}
    </ul>
  );
}
