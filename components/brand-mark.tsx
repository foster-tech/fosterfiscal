import Link from "next/link";

export function BrandMark({ compact = false, href = "/" }: { compact?: boolean; href?: string }) {
  return (
    <Link className="brand" href={href} aria-label="FosterFiscal — inicio">
      <span className="brand-symbol" aria-hidden="true">
        <span>F</span>
        <i />
      </span>
      {!compact && (
        <span className="brand-wordmark">
          Foster<span>Fiscal</span>
        </span>
      )}
    </Link>
  );
}
