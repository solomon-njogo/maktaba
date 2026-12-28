export type BookStatus = "Reading" | "Done" | "TBR" | "To-Buy" | "DNF";
export type BorrowedFlag = "Yes" | "No";
export type BookFormat = "Hardcover" | "Paperback" | "Ebook" | "Audiobook";

export interface BookNote {
  id: string;
  type: "note" | "quote";
  page?: number;
  content: string;
  createdAt: string;
}

export interface LoanRecord {
  id: string;
  borrower: string;
  borrowedOn: string;
  returnedOn: string;
}

export interface AirtableBook {
  id: string;
  Title: string;
  Publishers?: string[];
  PublishDate?: string;
  ISBN13?: string[];
  ISBN10?: string[];
  Author: string;
  ISBN?: string;
  Status?: BookStatus;
  StartDate?: string;
  EndDate?: string;
  Borrowed?: BorrowedFlag;
  BorrowedBy?: string;
  BorrowedOn?: string;
  BorrowedUntil?: string;
  DateAdded?: string;
  Genre?: string;
  Description?: string;
  Thumbnail?: string;
  DeletedAt?: string;
}

export interface OpenLibraryBookDetails {
  title: string;
  publishers?: string[];
  publish_date?: string;
  isbn_13?: string[];
  isbn_10?: string[];
  covers?: number[];
  authors?: Array<{ name: string; key: string }>;
}

export interface OpenLibraryResponse {
  [isbnKey: string]: {
    details: OpenLibraryBookDetails;
  };
}

export interface GoogleBooksVolumeInfo {
  title?: string;
  subtitle?: string;
  authors?: string[];
  categories?: string[];
  description?: string;
  publisher?: string;
  publishedDate?: string;
  averageRating?: number;
  ratingsCount?: number;
  industryIdentifiers?: Array<{
    type: string;
    identifier: string;
  }>;
  imageLinks?: {
    extraLarge?: string;
    large?: string;
    medium?: string;
    small?: string;
    thumbnail?: string;
    smallThumbnail?: string;
  };
}

export interface GoogleBooksResponse {
  totalItems?: number;
  items?: Array<{
    id?: string;
    volumeInfo?: GoogleBooksVolumeInfo;
  }>;
}

export interface FormattedBookResponse {
  id?: string;
  Title: string;
  Author: string;
  ISBN?: string;
  Status: BookStatus;
  StartDate?: string;
  EndDate?: string;
  Borrowed?: BorrowedFlag;
  BorrowedBy?: string;
  BorrowedOn?: string;
  BorrowedUntil?: string;
  DateAdded?: string;
  Genre?: string;
  Description?: string;
  Thumbnail?: string;
  coverUrl?: string;
  TotalPages?: number;
  CurrentPage?: number;
  Format?: BookFormat;
  Notes?: BookNote[];
  RereadCount?: number;
  RereadDates?: string[];
  LoanHistory?: LoanRecord[];
  inLibrary: boolean;
}

export interface BookUpdatePayload {
  ISBN?: string;
  Title?: string;
  Author?: string;
  Genre?: string;
  Description?: string;
  Thumbnail?: string;
  Status?: BookStatus;
  StartDate?: string;
  EndDate?: string;
  Borrowed?: BorrowedFlag;
  BorrowedBy?: string;
  BorrowedOn?: string;
  BorrowedUntil?: string;
  TotalPages?: number;
  CurrentPage?: number;
  Format?: BookFormat;
  Notes?: BookNote[];
  RereadCount?: number;
  RereadDates?: string[];
  LoanHistory?: LoanRecord[];
}

export type BookCreatePayload = BookUpdatePayload;

export type CatalogProviderId =
  | "google-books"
  | "open-library"
  | "hardcover"
  | "isbndb"
  | "big-book";

export type MissingCatalogField = "description" | "cover" | "isbn";

export interface CatalogSearchCandidate {
  id: string;
  title: string;
  authors: string[];
  author: string;
  isbn13?: string;
  isbn10?: string;
  isbn?: string;
  description?: string;
  rawGenres: string[];
  genre?: string;
  coverUrl?: string;
  publishYear?: string;
  publisher?: string;
  sources: CatalogProviderId[];
  openLibraryWorkKey?: string;
  missingFields: MissingCatalogField[];
  averageRating?: number;
  ratingsCount?: number;
  readingLogCount?: number;
  editionCount?: number;
}

export interface CatalogSearchResponse {
  query: string;
  results: CatalogSearchCandidate[];
  providersUsed: CatalogProviderId[];
}

export interface DiscoveryLibrarySeed {
  isbn?: string;
  title: string;
  author?: string;
  genre?: string;
  status: BookStatus;
  startDate?: string;
  endDate?: string;
  dateAdded?: string;
}

export type DiscoveryReasonKind =
  | "author"
  | "genre"
  | "adjacent-genre"
  | "trending"
  | "popular";

export interface DiscoveryRecommendation extends CatalogSearchCandidate {
  score: number;
  popularityScore: number;
  affinityScore: number;
  reason: string;
  reasonKind: DiscoveryReasonKind;
  matchedGenre?: string;
  matchedAuthor?: string;
}

export interface DiscoveryTasteSummary {
  totalBooks: number;
  topGenres: Array<{ genre: string; weight: number; count: number }>;
  topAuthors: Array<{ author: string; weight: number; count: number }>;
  adjacentGenres: string[];
  mode: "personalized" | "cold-start";
}

export interface DiscoveryRequest {
  books?: DiscoveryLibrarySeed[];
  limit?: number;
  popularLimit?: number;
  refreshSeed?: number;
}

export interface DiscoveryResponse {
  recommendations: DiscoveryRecommendation[];
  popular: DiscoveryRecommendation[];
  suggestedGenres: string[];
  profile: DiscoveryTasteSummary;
  providersUsed: CatalogProviderId[];
  generatedAt: string;
}