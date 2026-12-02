import type { FormattedBookResponse } from "@/types/books";

export function warmCoverCache(_books: FormattedBookResponse[]) {
  if (typeof window === "undefined" || typeof Image === "undefined") return;
  const warmedUrls = new Set<string>();
  for (const book of _books) {
    for (const url of [book.coverUrl, book.Thumbnail]) {
      if (!url || warmedUrls.has(url)) continue;
      warmedUrls.add(url);
      const image = new Image();
      image.referrerPolicy = "no-referrer";
      image.src = url;
    }
  }
}