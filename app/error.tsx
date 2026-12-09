"use client";

import Image from "next/image";
import Link from "next/link";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="not-found-page">
    <Link className="not-found-brand" href="/" aria-label="まちぽ トップへ"><Image src="/app-icon.png" alt="" width={56} height={50} /><span>まちぽ</span></Link>
    <h1>うまく表示できませんでした</h1>
    <p>通信状況を確認して、もう一度お試しください。続く場合は時間をおいてから開き直してください。</p>
    <button className="primary-button" type="button" onClick={reset}>もう一度読み込む</button>
  </main>;
}
