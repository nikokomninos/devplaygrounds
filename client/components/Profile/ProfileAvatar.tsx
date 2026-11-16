"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import Image from "next/image";
import { Icon } from "@iconify/react/offline";
import userIcon from "@iconify-icons/tabler/user";
import Spinner from "@/components/Common/Spinner";

interface ProfileAvatarProps {
  username: string;
  imageUrl: string | null;
  isOwner: boolean;
  size?: "compact" | "small" | "default";
}

export default function ProfileAvatar({
  username,
  imageUrl,
  isOwner,
  size = "default",
}: ProfileAvatarProps) {
  const { user } = useUser();
  const avatarSize = {
    compact: "size-6",
    small: "size-12",
    default: "size-24",
  }[size];
  const iconSize = { compact: 16, small: 24, default: 48 }[size];
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const source =
    isOwner && user ? (user.hasImage ? user.imageUrl : null) : imageUrl;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-secondary text-secondary-foreground ${avatarSize}`}
      role="img"
      aria-label={`${username}'s avatar`}
    >
      {source && failedImage !== source && loadedImage !== source ? (
        <Spinner size={size === "compact" ? 3 : 5} label="Loading avatar" />
      ) : (
        <Icon
          icon={userIcon}
          width={iconSize}
          height={iconSize}
          aria-hidden="true"
        />
      )}
      {source && failedImage !== source && (
        <Image
          src={source}
          alt=""
          width={96}
          height={96}
          unoptimized
          onLoad={() => setLoadedImage(source)}
          onError={() => setFailedImage(source)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-150 motion-reduce:transition-none ${loadedImage === source ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}
