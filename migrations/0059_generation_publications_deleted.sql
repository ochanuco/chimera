-- X のポストを後から消したことの印。削除の時刻は管理しないので真偽値で持つ。「公開済み」の判定には使わない（docs/domain-model.md#publication）。
ALTER TABLE generation_publications ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1));
