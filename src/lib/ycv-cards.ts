import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { ycv } from './ycv';

const photos = import.meta.glob<{ default: ImageMetadata }>('../assets/guests/*.{jpg,jpeg,png,webp}', { eager: true });

function photoModule(file: string) {
  const key = Object.keys(photos).find((path) => path.split('/').pop() === file);
  return key ? photos[key].default : undefined;
}

export async function ycvCards() {
  return Promise.all(ycv.guests.map(async (guest) => {
    const image = photoModule(guest.photo);
    return {
      ...guest,
      portrait: image
        ? await getImage({ src: image, width: 256, height: 256, format: 'webp', quality: 90 })
        : null,
    };
  }));
}
