import { useLocalSearchParams } from 'expo-router';

import BookDetailScreen from '@/screens/book-detail';
import { cleanIsbnString } from '@/lib/isbn';

export default function BookRoute() {
  const { isbn } = useLocalSearchParams<{ isbn: string }>();
  const raw = Array.isArray(isbn) ? isbn[0] : isbn;
  const code = raw ? cleanIsbnString(raw) : '';

  return <BookDetailScreen isbn={code} />;
}