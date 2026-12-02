import LibraryScreen from '@/screens/library';

export default function ReadingRoute() {
  return (
    <LibraryScreen
      title="Reading"
      description="Titles currently in progress."
      filters={{ status: 'Reading' }}
    />
  );
}