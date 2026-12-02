export type BookStatus = "Reading" | "Done" | "TBR" | "To-Buy";
export type BorrowedFlag = "Yes" | "No";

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
}

export interface CatalogSearchResponse {
  query: string;
  results: CatalogSearchCandidate[];
  providersUsed: CatalogProviderId[];
}