CREATE TABLE members (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX device_owner ON devices(owner,expires);
-- Retain only operation fingerprints, never previous private values.
CREATE TABLE operations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  op TEXT NOT NULL,
  digest TEXT NOT NULL,
  version INTEGER NOT NULL,
  UNIQUE(owner,op)
);
CREATE TABLE entries (
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('archive','pantry')),
  id TEXT NOT NULL,
  seq INTEGER NOT NULL REFERENCES operations(seq) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  value TEXT,
  PRIMARY KEY(owner,kind,id)
);
CREATE INDEX owner_cursor ON entries(owner,seq);
CREATE TABLE windows (
  bucket TEXT PRIMARY KEY, window INTEGER NOT NULL, hits INTEGER NOT NULL
);
