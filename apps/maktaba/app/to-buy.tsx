import LibraryScreen from '@/screens/library';

export default function ToBuyRoute() {
  return (
    <LibraryScreen
      title="To-Buy"
      description="Titles planned for purchase."
      filters={{ status: 'To-Buy' }}
    />
  );
}