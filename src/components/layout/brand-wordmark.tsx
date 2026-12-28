type Props = {
  className?: string
}

export function BrandWordmark({ className }: Props) {
  return (
    // Static brand asset from /public; next/image is unnecessary for this SVG.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/wordmark.svg"
      alt=""
      width={8}
      height={36}
      className={className ?? "h-9 w-2 shrink-0 self-start"}
    />
  )
}
