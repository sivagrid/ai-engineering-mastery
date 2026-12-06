-- Example protected file: the protect-files hook and the Edit(./migrations/**) deny rule keep Claude out of here.
CREATE TABLE orders (id TEXT PRIMARY KEY, total_cents INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
