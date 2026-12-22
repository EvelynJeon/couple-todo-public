CREATE TABLE IF NOT EXISTS couple_spaces (
  id uuid PRIMARY KEY,
  state jsonb NOT NULL DEFAULT '{"items":[],"food":[],"movies":[],"palettes":{}}',
  revision integer NOT NULL DEFAULT 0,
  invite_code text UNIQUE,
  invite_expires timestamptz
);

CREATE TABLE IF NOT EXISTS couple_members (
  user_id text PRIMARY KEY,
  space_id uuid NOT NULL REFERENCES couple_spaces(id),
  seat integer NOT NULL CHECK (seat IN (0, 1)),
  UNIQUE (space_id, seat)
);
