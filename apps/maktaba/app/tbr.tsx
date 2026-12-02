import LibraryScreen from '@/screens/library';

export default function TbrRoute() {
  return (
    <LibraryScreen
      title="TBR"
      description="What is next in the reading pipeline."
      filters={{ status: 'TBR' }}
    />
  );
}