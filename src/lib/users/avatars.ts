/** Profile images served from /public/profiles */
export const PROFILE_IMAGES = [
  "profile-1.svg",
  "profile-2.svg",
  "profile-3.svg",
  "profile-4.svg",
  "profile-5.svg",
  "profile-6.svg",
  "profile-7.svg",
  "profile-8.svg",
] as const;

function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function pickRandomProfileImage() {
  const idx = Math.floor(Math.random() * PROFILE_IMAGES.length);
  return `/profiles/${PROFILE_IMAGES[idx]}`;
}

export function getProfileImageUrl(userId: string, storedUrl?: string | null) {
  if (storedUrl) return storedUrl;
  const idx = hashString(userId) % PROFILE_IMAGES.length;
  return `/profiles/${PROFILE_IMAGES[idx]}`;
}
