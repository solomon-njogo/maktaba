import LibraryScreen from '@/screens/library';

export default function BorrowedRoute() {
  return (
    <LibraryScreen
      title="Borrowed"
      description="Books that are out on loan."
      filters={{ borrowed: 'Yes' }}
    />
  );
}