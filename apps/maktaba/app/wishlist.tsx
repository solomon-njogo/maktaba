import LibraryScreen from '@/screens/library';

export default function WishlistRoute() {
  return (
    <LibraryScreen
      title="Wishlist"
      description="Titles you plan to acquire."
      filters={{ status: 'To-Buy' }}
    />
  );
}
