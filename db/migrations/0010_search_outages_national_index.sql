-- search_outages' WHERE clause ORs the spatial GIST match with
-- `metadata->>'scope' = 'national'` (0009). With no index on that branch,
-- Postgres cannot satisfy the OR from indexes alone and falls back to a
-- sequential scan of the whole outages table on every map read, regardless
-- of viewport size. A partial index on the rare 'national' rows lets the
-- planner combine both branches as a bitmap OR instead.

CREATE INDEX IF NOT EXISTS idx_outages_scope_national ON outages ((metadata->>'scope'))
  WHERE metadata->>'scope' = 'national';
