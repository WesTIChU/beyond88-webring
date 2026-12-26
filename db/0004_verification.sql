ALTER TABLE submissions ADD COLUMN last_successful_check TEXT;
ALTER TABLE submissions ADD COLUMN last_failed_check TEXT;
ALTER TABLE submissions ADD COLUMN consecutive_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE submissions ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE submissions ADD COLUMN verification_error TEXT;
ALTER TABLE submissions ADD COLUMN removal_branch_name TEXT;
ALTER TABLE submissions ADD COLUMN removal_pull_request_number INTEGER;
ALTER TABLE submissions ADD COLUMN removal_pull_request_url TEXT;
