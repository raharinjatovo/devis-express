CREATE TABLE espaces (
  id text PRIMARY KEY,
  cree_le timestamptz NOT NULL,
  expire_le timestamptz NOT NULL
);
CREATE INDEX espaces_expire_le ON espaces (expire_le);

CREATE TABLE devis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espace_id text NOT NULL REFERENCES espaces (id) ON DELETE CASCADE,
  numero text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  statut text NOT NULL DEFAULT 'nouveau' CHECK (statut IN ('nouveau', 'envoye', 'vu', 'accepte', 'refuse')),
  jeton text UNIQUE,
  client_nom text NOT NULL,
  client_email text NOT NULL,
  demande jsonb NOT NULL,
  prestation text NOT NULL,
  remise integer NOT NULL DEFAULT 0 CHECK (remise BETWEEN 0 AND 30),
  tva integer NOT NULL CHECK (tva IN (10, 20)),
  validite_jours integer NOT NULL DEFAULT 30,
  cree_le timestamptz NOT NULL,
  envoye_le timestamptz,
  expire_le timestamptz,
  repondu_le timestamptz,
  signataire text,
  motif_refus text,
  UNIQUE (espace_id, numero)
);

CREATE TABLE lignes_devis (
  devis_id uuid NOT NULL REFERENCES devis (id) ON DELETE CASCADE,
  position integer NOT NULL,
  libelle text NOT NULL,
  quantite numeric(10, 2) NOT NULL CHECK (quantite > 0),
  unite text NOT NULL,
  prix_unitaire_centimes integer NOT NULL CHECK (prix_unitaire_centimes >= 0),
  PRIMARY KEY (devis_id, position)
);

CREATE TABLE evenements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  devis_id uuid NOT NULL REFERENCES devis (id) ON DELETE CASCADE,
  type text NOT NULL,
  detail text NOT NULL DEFAULT '',
  cree_le timestamptz NOT NULL
);
CREATE INDEX evenements_devis ON evenements (devis_id, id);
