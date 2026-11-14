-- PAT-83: pin each recipe_revisions row to an engine SemVer.
-- Journal idx 3 / 0003_revision-engine-version, after PAT-110 (#69) 0002_oauth-attempts.
-- Snapshot prevId is #69's 0002 id (3d8463e6-89bd-4c36-b7a2-5ba40076bb3f). Do not regenerate this SQL.
--
-- Invariant: #70 is not deployed alone; #71 supersedes it. No host ever runs engine 1.1.0
-- without this column. Unanimous 1.1.0 rolls therefore do not prove the revision originated
-- on 1.1.0 (it may be a 1.0.0 revision rolled after a local 1.1.0 binary).
--
-- SQLite ADD COLUMN NOT NULL needs a DEFAULT for existing rows. 'unresolved' is that default.
-- Then:
--   1.0.0 iff no match-stroke AND at least one 1.0.0 roll AND no non-1.0.0 rolls
--   1.1.0 iff match-stroke AND every roll (if any) is 1.1.0
--   else unresolved (generic unrolled, 1.1.0 rolls on a non-match-stroke revision,
--   unanimous unavailable roll versions, mixed rolls, or match-stroke with non-1.1.0 rolls)

ALTER TABLE `recipe_revisions` ADD `engine_version` text DEFAULT 'unresolved' NOT NULL;
--> statement-breakpoint
UPDATE `recipe_revisions`
SET `engine_version` = '1.0.0'
WHERE `engine_version` = 'unresolved'
AND NOT EXISTS (
	SELECT 1 FROM json_each(`recipe_revisions`.`recipe_json`, '$.layers') AS `layer`
	WHERE json_extract(`layer`.`value`, '$.designs.fill.basis') = 'match-stroke'
)
AND EXISTS (
	SELECT 1 FROM `rolls`
	WHERE `rolls`.`revision_id` = `recipe_revisions`.`id`
	AND `rolls`.`engine_version` = '1.0.0'
)
AND NOT EXISTS (
	SELECT 1 FROM `rolls`
	WHERE `rolls`.`revision_id` = `recipe_revisions`.`id`
	AND `rolls`.`engine_version` <> '1.0.0'
);
--> statement-breakpoint
UPDATE `recipe_revisions`
SET `engine_version` = '1.1.0'
WHERE `engine_version` = 'unresolved'
AND EXISTS (
	SELECT 1 FROM json_each(`recipe_revisions`.`recipe_json`, '$.layers') AS `layer`
	WHERE json_extract(`layer`.`value`, '$.designs.fill.basis') = 'match-stroke'
)
AND NOT EXISTS (
	SELECT 1 FROM `rolls`
	WHERE `rolls`.`revision_id` = `recipe_revisions`.`id`
	AND `rolls`.`engine_version` <> '1.1.0'
);
