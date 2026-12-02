import { Redirect } from 'expo-router';

/** Legacy path; Wishlist is the canonical route. */
export default function ToBuyRedirect() {
  return <Redirect href="/wishlist" />;
}
