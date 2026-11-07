-- PAT-83: pin each recipe_revisions row to an engine SemVer.
-- Journal idx 2 / filename 0002 until PAT-110 (#69) lands 0002_oauth-attempts. After #69 merges,
-- merge origin/dev, rename this to 0003_revision-engine-version, set journal idx 3, and point
-- 0003_snapshot.json prevId at #69's 0002 snapshot id. Do not regenerate this SQL.
--
-- SQLite ADD COLUMN NOT NULL needs a DEFAULT for existing rows. 'unresolved' is that default:
-- it is not a guess. Rows with a single source of evidence (unanimous roll engineVersion, or
-- match-stroke JSON with no rolls) are then filled. Absent or conflicting evidence stays unresolved.

ALTER TABLE `recipe_revisions` ADD `engine_version` text DEFAULT 'unresolved' NOT NULL;
--> statement-breakpoint
UPDATE `recipe_revisions`
SET `engine_version` = (
	SELECT MIN(`rolls`.`engine_version`) FROM `rolls` WHERE `rolls`.`revision_id` = `recipe_revisions`.`id`
)
WHERE `id` IN (
	SELECT `revision_id` FROM `rolls` GROUP BY `revision_id` HAVING COUNT(DISTINCT `engine_version`) = 1
)
AND (
	NOT EXISTS (
		SELECT 1 FROM json_each(`recipe_revisions`.`recipe_json`, '$.layers') AS `layer`
		WHERE json_extract(`layer`.`value`, '$.designs.fill.basis') = 'match-stroke'
	)
	OR (
		SELECT MIN(`rolls`.`engine_version`) FROM `rolls` WHERE `rolls`.`revision_id` = `recipe_revisions`.`id`
	) = '1.1.0'
);
--> statement-breakpoint
UPDATE `recipe_revisions`
SET `engine_version` = '1.1.0'
WHERE `engine_version` = 'unresolved'
AND NOT EXISTS (SELECT 1 FROM `rolls` WHERE `rolls`.`revision_id` = `recipe_revisions`.`id`)
AND EXISTS (
	SELECT 1 FROM json_each(`recipe_revisions`.`recipe_json`, '$.layers') AS `layer`
	WHERE json_extract(`layer`.`value`, '$.designs.fill.basis') = 'match-stroke'
);
