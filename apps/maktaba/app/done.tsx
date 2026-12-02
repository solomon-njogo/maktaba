import LibraryScreen from '@/screens/library';

export default function DoneRoute() {
  return (
    <LibraryScreen
      title="Done"
      description="Finished books and reading history."
      filters={{ status: 'Done' }}
    />
  );
}