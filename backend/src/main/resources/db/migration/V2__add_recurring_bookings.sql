-- Metadata table to track recurring series
CREATE TABLE booking_series (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT      NOT NULL,
    desk_id         BIGINT      NOT NULL,
    recurrence_type VARCHAR(50) NOT NULL, -- 'WEEKLY' for now
    start_date      DATE        NOT NULL,
    end_date        DATE        NOT NULL,
    day_of_week     INT         NOT NULL, -- 1=Monday, 7=Sunday
    time_start      TIME        NOT NULL,
    time_end        TIME        NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_booking_series_desk
        FOREIGN KEY (desk_id) REFERENCES desk (id) ON DELETE CASCADE,
    CONSTRAINT fk_booking_series_user
        FOREIGN KEY (user_id) REFERENCES app_user (id) ON DELETE CASCADE
);

-- Add optional series reference to existing booking table
ALTER TABLE booking
ADD COLUMN series_id BIGINT NULL,
ADD CONSTRAINT fk_booking_series
    FOREIGN KEY (series_id) REFERENCES booking_series (id) ON DELETE CASCADE;

CREATE INDEX idx_booking_series_id ON booking(series_id);
CREATE INDEX idx_booking_series_user_desk ON booking_series(user_id, desk_id);
