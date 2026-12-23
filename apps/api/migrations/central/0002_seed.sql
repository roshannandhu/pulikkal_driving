-- Central seed rows (docs/03-data-model.md §2)

INSERT INTO branches (id, slug, name, code_prefix, db_binding, r2_binding, wa_sender_id, active, created_at)
VALUES
  (1, 'pulikkal', 'Pulikkal Motor Driving School', 'PLK', 'DB_BRANCH_PULIKKAL', 'FILES_PULIKKAL', NULL, 1, '2026-12-20T00:00:00Z'),
  (2, 'branch2', 'Pulikkal Motor Driving School, Branch 2', 'PM2', 'DB_BRANCH_BRANCH2', 'FILES_BRANCH2', NULL, 1, '2026-12-20T00:00:00Z');
