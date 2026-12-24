"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  angreKopiering,
  endreKopiering,
  fjernKopi,
  hentKopimal,
  kopierKommentar,
} from "@/lib/krav/kopiering";

type Svar<T> = { ok: true; data: T } | { ok: false; feil: string };

async function utfor<T>(kall: Promise<Svar<T>>) {
  const svar = await kall;
  if (!svar.ok) throw new Error(svar.feil);
  return svar.data;
}

export function useKopimal(vegobjekttypeId: number, egenskapstypeId: number, aktiv: boolean) {
  return useQuery({
    queryKey: ["kopimal", vegobjekttypeId, egenskapstypeId],
    queryFn: () => utfor(hentKopimal({ vegobjekttypeId, egenskapstypeId })),
    enabled: aktiv,
    staleTime: 0,
  });
}

export function useKopiering() {
  const queryClient = useQueryClient();
  const oppdater = () => {
    queryClient.invalidateQueries({ queryKey: ["krav"] });
    queryClient.invalidateQueries({ queryKey: ["kopimal"] });
  };

  const kopier = useMutation({
    mutationFn: (input: { vegobjekttypeId: number; egenskapstypeId: number; mal: number[] }) =>
      utfor(kopierKommentar(input)),
    onSettled: oppdater,
  });
  const endre = useMutation({
    mutationFn: (input: { kopieringId: number; tekst: string }) => utfor(endreKopiering(input)),
    onSettled: oppdater,
  });
  const angre = useMutation({
    mutationFn: (kopieringId: number) => utfor(angreKopiering({ kopieringId })),
    onSettled: oppdater,
  });
  const fjern = useMutation({
    mutationFn: (input: { kopieringId: number; vegobjekttypeId: number }) =>
      utfor(fjernKopi(input)),
    onSettled: oppdater,
  });

  return { kopier, endre, angre, fjern };
}
