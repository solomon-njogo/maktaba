import type { DiscoverySelectableBook } from '@/components/discovery-book-modal';
import type { CatalogSearchCandidate } from '@/types/books';

let selection: DiscoverySelectableBook | null = null;

export function setDiscoverySelection(book: DiscoverySelectableBook) {
  selection = book;
}

export function getDiscoverySelection() {
  return selection;
}

export function clearDiscoverySelection() {
  selection = null;
}

export function candidateKey(candidate: CatalogSearchCandidate) {
  return candidate.id || candidate.isbn13 || candidate.isbn || candidate.title;
}

export function candidateIsbn(candidate: CatalogSearchCandidate) {
  return candidate.isbn13 || candidate.isbn || candidate.isbn10 || '';
}
