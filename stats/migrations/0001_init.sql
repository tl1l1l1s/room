-- 시간별 숫자만 둔다. 방문자나 세션을 가리키는 칸은 없다
CREATE TABLE IF NOT EXISTS hourly (
  hour   INTEGER NOT NULL,             -- UTC 기준, 1970년부터 센 시간 수
  metric TEXT NOT NULL CHECK (metric IN ('visit', 'bot', 'room', 'project', 'model_ok', 'model_no', 'model_err')),
  key    TEXT NOT NULL DEFAULT '' CHECK (length(key) <= 41),
  n      INTEGER NOT NULL CHECK (n > 0),
  PRIMARY KEY (hour, metric, key)
) WITHOUT ROWID;
