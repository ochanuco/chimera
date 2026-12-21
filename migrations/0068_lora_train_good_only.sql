-- 学習セットは good の絵だけにする。元絵が自分か子孫で good でない、original が消えた、元絵でない、のいずれかの lora:train の付与を外す。
-- deploy: allow-row-loss generation_tags
DELETE FROM generation_tags
WHERE tag_id IN (SELECT id FROM tags WHERE name = 'lora:train')
  AND generation_id NOT IN (
    WITH RECURSIVE good_line(id) AS (
      SELECT id FROM generations WHERE rating = 'good'
      UNION SELECT g.refines_generation_id FROM generations g JOIN good_line l ON l.id = g.id WHERE g.refines_generation_id IS NOT NULL
    )
    SELECT g.id FROM generations g
    WHERE g.refines_generation_id IS NULL AND g.original_purged_at IS NULL AND g.id IN (SELECT id FROM good_line)
  );
