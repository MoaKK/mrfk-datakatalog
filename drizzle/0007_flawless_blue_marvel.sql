CREATE TABLE "kommentarkopiering" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "kommentarkopiering_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kilde_vegobjekttype_id" integer NOT NULL,
	"kilde_egenskapstype_id" integer NOT NULL,
	"egenskap_navn" text NOT NULL,
	"tekst" text NOT NULL,
	"opprettet" timestamp with time zone DEFAULT now() NOT NULL,
	"oppdatert" timestamp with time zone DEFAULT now() NOT NULL,
	"utfort_av" text,
	CONSTRAINT "kommentarkopiering_tekst_lengde" CHECK (char_length("kommentarkopiering"."tekst") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "kopiert_kommentar" (
	"kopiering_id" integer NOT NULL,
	"vegobjekttype_id" integer NOT NULL,
	"egenskapstype_id" integer NOT NULL,
	CONSTRAINT "kopiert_kommentar_kopiering_id_vegobjekttype_id_pk" PRIMARY KEY("kopiering_id","vegobjekttype_id")
);
--> statement-breakpoint
ALTER TABLE "kommentarkopiering" ADD CONSTRAINT "kommentarkopiering_utfort_av_user_id_fk" FOREIGN KEY ("utfort_av") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kopiert_kommentar" ADD CONSTRAINT "kopiert_kommentar_kopiering_id_kommentarkopiering_id_fk" FOREIGN KEY ("kopiering_id") REFERENCES "public"."kommentarkopiering"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kommentarkopiering_kilde_idx" ON "kommentarkopiering" USING btree ("kilde_vegobjekttype_id","kilde_egenskapstype_id");--> statement-breakpoint
CREATE INDEX "kopiert_kommentar_mal_idx" ON "kopiert_kommentar" USING btree ("vegobjekttype_id","egenskapstype_id");