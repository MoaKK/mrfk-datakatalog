"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { anvendEndring, type Kravendring } from "@/lib/krav/endring";
import type { EgenskapInfo } from "@/lib/krav/standard";
import { lagreKravendring } from "@/lib/krav/lagre";
import type { Hendelseside, Kravdata, Kravoversikt } from "@/lib/krav/typer";

export const kravKey = (vegobjekttypeId: number) => ["krav", vegobjekttypeId] as const;
export const kravoversiktKey = ["kravoversikt"] as const;

export function useKravoversikt() {
  return useQuery({
    queryKey: kravoversiktKey,
    queryFn: async () => {
      const res = await fetch("/api/krav", { headers: { Accept: "application/json" } });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { feil?: string } | null;
        throw new Error(body?.feil ?? `Feil ${res.status}`);
      }
      return res.json() as Promise<Kravoversikt>;
    },
    staleTime: 30_000,
  });
}

export function useKrav(vegobjekttypeId: number) {
  return useQuery({
    queryKey: kravKey(vegobjekttypeId),
    queryFn: async () => {
      const res = await fetch(`/api/krav/${vegobjekttypeId}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { feil?: string } | null;
        throw new Error(body?.feil ?? `Feil ${res.status}`);
      }
      return res.json() as Promise<Kravdata>;
    },
    enabled: Number.isInteger(vegobjekttypeId) && vegobjekttypeId > 0,
    staleTime: 30_000,
  });
}

export function useHendelser(vegobjekttypeId: number) {
  return useInfiniteQuery({
    queryKey: [...kravKey(vegobjekttypeId), "hendelser"],
    queryFn: async ({ pageParam }) => {
      const sok = pageParam === null ? "" : `?for=${pageParam}`;
      const res = await fetch(`/api/krav/${vegobjekttypeId}/hendelser${sok}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { feil?: string } | null;
        throw new Error(body?.feil ?? `Feil ${res.status}`);
      }
      return res.json() as Promise<Hendelseside>;
    },
    initialPageParam: null as number | null,
    getNextPageParam: (side) => side.neste,
    staleTime: 30_000,
  });
}

export function useLagreKrav(vegobjekttypeId: number, egenskaper: EgenskapInfo[] = []) {
  const queryClient = useQueryClient();
  const key = kravKey(vegobjekttypeId);

  return useMutation({
    mutationKey: key,
    mutationFn: async (endring: Kravendring) => {
      const resultat = await lagreKravendring(endring);
      if (!resultat.ok) throw new Error(resultat.feil);
    },
    onMutate: async (endring) => {
      await queryClient.cancelQueries({ queryKey: key });
      const forrige = queryClient.getQueryData<Kravdata>(key);
      queryClient.setQueryData<Kravdata>(key, (data) => anvendEndring(data, endring, egenskaper));
      return { forrige };
    },
    onError: (_feil, _endring, kontekst) => {
      if (kontekst?.forrige) queryClient.setQueryData(key, kontekst.forrige);
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: key }) > 1) return;
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: kravoversiktKey });
    },
  });
}
