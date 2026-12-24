export interface Egenskapskrav {
  kreves: boolean;
  beskrivelse: string | null;
}

export interface Kravdata {
  fkb: boolean;
  fkbKommentar: string | null;
  tilleggsinformasjon: string | null;
  elektro: boolean;
  egenskaper: Record<string, Egenskapskrav>;
  vurdert: boolean;
  sistRevidert: string | null;
  antallHendelser: number;
  kopier: KopiertKommentar[];
  kopieringer: Kommentarkopiering[];
}

export interface KopiertKommentar {
  kopieringId: number;
  egenskapstypeId: number;
  tekst: string;
  kildeVegobjekttypeId: number;
  kildeNavn: string;
}

export interface Kommentarkopiering {
  id: number;
  egenskapstypeId: number;
  tekst: string;
  antall: number;
  opprettet: string;
}

export interface Kopimal {
  vegobjekttypeId: number;
  vegobjekttypeNavn: string;
  egenskapstypeId: number;
  harKommentar: boolean;
  harSammeKommentar: boolean;
  vurdert: boolean;
}

export interface Kravhendelse {
  id: number;
  beskrivelse: string;
  tidspunkt: string;
}

export interface Kravoversikt {
  medKrav: number[];
  elektro: number[];
}

export interface Hendelseside {
  hendelser: Kravhendelse[];
  neste: number | null;
}
