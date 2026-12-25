-- 报表门户初始结构（全合成数据，SEED=20261224）
CREATE TABLE IF NOT EXISTS departments (
  id   int PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS viewers (
  id      int PRIMARY KEY,
  emp_id  text NOT NULL UNIQUE,
  name    text NOT NULL,
  dept_id int NOT NULL REFERENCES departments(id),
  email   text NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id           bigserial PRIMARY KEY,
  dept_id      int  NOT NULL REFERENCES departments(id),
  viewer_id    int  NOT NULL REFERENCES viewers(id),
  period_start date NOT NULL,
  period_end   date NOT NULL,
  metric       text NOT NULL,
  amount       numeric(12,2) NOT NULL,
  qty          int  NOT NULL,
  region       text NOT NULL,
  channel      text NOT NULL,
  status       text NOT NULL,
  title        text NOT NULL,
  note         text,
  created_by   text,
  source       text,
  reviewed_by  text,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reports_dept_idx ON reports (dept_id);
CREATE INDEX IF NOT EXISTS reports_updated_idx ON reports (updated_at DESC);
