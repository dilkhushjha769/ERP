CREATE TABLE attendance_sessions (
    id text PRIMARY KEY,
    csrf text NOT NULL,
    expires timestamptz NOT NULL,
    revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
    saved_marks jsonb CHECK (jsonb_typeof(saved_marks) = 'object'),
    last_vision timestamptz
);
CREATE INDEX attendance_sessions_expiry ON attendance_sessions (expires);

CREATE TABLE attendance_drafts (
    id text PRIMARY KEY,
    session_id text NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    expires timestamptz NOT NULL,
    revision bigint NOT NULL CHECK (revision >= 0),
    confirmed_marks jsonb CHECK (jsonb_typeof(confirmed_marks) = 'object')
);
CREATE INDEX attendance_drafts_session_expiry ON attendance_drafts (session_id, expires);
