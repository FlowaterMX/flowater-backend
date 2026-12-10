CREATE TABLE IF NOT EXISTS reading (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    timestamp DATETIME(3) NOT NULL,
    light_flow FLOAT NOT NULL,
    medium_flow FLOAT NOT NULL,
    water_distance FLOAT NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS alert (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    type VARCHAR(30) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    message VARCHAR(255) NOT NULL,
    start_time DATETIME(3) NOT NULL,
    end_time DATETIME(3) DEFAULT NULL,
    PRIMARY KEY (id),
    CONSTRAINT chk_alert_times
        CHECK (end_time IS NULL OR end_time >= start_time)
);
