-- Anonymous usage: one row per install per day (D-048). No IP address, no names, no paths.
CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  install TEXT NOT NULL,
  app TEXT NOT NULL,
  os TEXT NOT NULL,
  preset TEXT,
  post TEXT,
  kind TEXT,
  ax INTEGER,
  ay INTEGER,
  az INTEGER,
  eda TEXT,
  units TEXT,
  PRIMARY KEY (day, install)
);
CREATE INDEX IF NOT EXISTS usage_install ON usage (install, day);
