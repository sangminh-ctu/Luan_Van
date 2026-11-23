ALTER TABLE users
    ADD COLUMN IF NOT EXISTS status VARCHAR(10) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'locked')),
    ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS user_status_event (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id),
    previous_status VARCHAR(10) NOT NULL CHECK (previous_status IN ('active', 'locked')),
    status VARCHAR(10) NOT NULL CHECK (status IN ('active', 'locked') AND status <> previous_status),
    reason VARCHAR(500) NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_status_event_user_latest_idx
    ON user_status_event (user_id, event_id DESC);
