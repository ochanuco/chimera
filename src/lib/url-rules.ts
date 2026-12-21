// URL 入力の述語。スキーマ宣言から呼ばれるので schemas にも検証ライブラリにも依存しない。

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function isParsableUrl(value: string): boolean {
  return parseUrl(value) !== null;
}
