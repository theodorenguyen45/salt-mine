CREATE TABLE IF NOT EXISTS scores (
  game  TEXT NOT NULL,
  pid   TEXT NOT NULL,
  name  TEXT NOT NULL,
  score INTEGER NOT NULL,
  ip    TEXT NOT NULL,
  ts    INTEGER NOT NULL,
  PRIMARY KEY (game, pid)
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (game, score DESC, ts ASC);
CREATE INDEX IF NOT EXISTS scores_ip ON scores (game, ip);
