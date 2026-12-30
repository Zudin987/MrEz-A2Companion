-- Run once in the D1 console. UTC day = integer days since Unix epoch.
CREATE TABLE IF NOT EXISTS installations (
  id TEXT PRIMARY KEY CHECK(length(id)=64),
  first_day INTEGER NOT NULL,
  last_day INTEGER NOT NULL CHECK(last_day >= first_day),
  version TEXT NOT NULL CHECK(length(version)<=32),
  assistants INTEGER NOT NULL CHECK(assistants BETWEEN 0 AND 1023)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS installations_last_day ON installations(last_day);
CREATE TABLE IF NOT EXISTS daily_budget (
  day INTEGER PRIMARY KEY,
  accepted INTEGER NOT NULL DEFAULT 0
);
-- The cap counts actual writes, not repeat heartbeats. Triggers execute in
-- the same transaction as the upsert, including concurrent requests.
CREATE TRIGGER IF NOT EXISTS analytics_budget_insert BEFORE INSERT ON installations
WHEN NOT EXISTS (SELECT 1 FROM installations WHERE id=NEW.id)
 AND COALESCE((SELECT accepted FROM daily_budget WHERE day=NEW.last_day),0)>=10000
BEGIN SELECT RAISE(ABORT,'analytics daily budget'); END;
CREATE TRIGGER IF NOT EXISTS analytics_budget_update BEFORE UPDATE ON installations
WHEN COALESCE((SELECT accepted FROM daily_budget WHERE day=NEW.last_day),0)>=10000
BEGIN SELECT RAISE(ABORT,'analytics daily budget'); END;
CREATE TRIGGER IF NOT EXISTS analytics_count_insert AFTER INSERT ON installations
BEGIN INSERT INTO daily_budget(day,accepted) VALUES(NEW.last_day,1)
ON CONFLICT(day) DO UPDATE SET accepted=accepted+1; END;
CREATE TRIGGER IF NOT EXISTS analytics_count_update AFTER UPDATE ON installations
BEGIN INSERT INTO daily_budget(day,accepted) VALUES(NEW.last_day,1)
ON CONFLICT(day) DO UPDATE SET accepted=accepted+1; END;
