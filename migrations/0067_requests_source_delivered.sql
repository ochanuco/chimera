-- request が手を入れた元の絵と、出力が納品済みかを、作るときに一度だけ決めて列に持つ。
-- 読む側は kind の一覧も payload_json も見ない。
ALTER TABLE requests ADD COLUMN source_generation_id TEXT;
ALTER TABLE requests ADD COLUMN delivered INTEGER NOT NULL DEFAULT 0 CHECK (delivered IN (0, 1));

-- 元の絵を指す kind の payload.generation_id を UUID にそろえる。generations に無い id は NULL のまま。
UPDATE requests
SET source_generation_id = COALESCE(
  (SELECT g.id FROM generations g WHERE g.id = json_extract(requests.payload_json, '$.generation_id')),
  (SELECT g.id FROM generations g WHERE g.short_id = json_extract(requests.payload_json, '$.generation_id'))
)
WHERE kind IN ('finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation');

-- 納品済みの判定。parameters_json.kind の hires-chain / deliver と deliver_only の repair は、旧い行のための例外。
UPDATE requests
SET delivered = 1
WHERE kind IN ('deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'finalize')
  OR json_extract(parameters_json, '$.kind') IN ('deliver', 'hires-chain')
  OR (json_extract(parameters_json, '$.kind') = 'repair' AND json_extract(parameters_json, '$.deliver_only') = 1);

CREATE INDEX idx_requests_source_generation_id ON requests(source_generation_id);
DROP INDEX idx_requests_payload_generation_id;
