import Image from "next/image";
import { getProfileImageUrl } from "@/lib/users/avatars";
import { cn } from "@/lib/utils";

export function UserAvatar({
  userId,
  name,
  avatarUrl,
  size = 40,
  className,
}: {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const src = getProfileImageUrl(userId, avatarUrl);

  return (
    <Image
      src={src}
      alt={name}
      width={size}
      height={size}
      className={cn("rounded-full object-cover bg-zinc-100", className)}
      style={{ width: size, height: size }}
    />
  );
}
