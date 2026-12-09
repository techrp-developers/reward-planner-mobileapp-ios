import React from 'react';
import { Image, type ImageProps, type ImageSourcePropType } from 'react-native';

export type CachedImageProps = Omit<ImageProps, 'source'> & {
  uri?: string | null;
  fallbackSource?: ImageSourcePropType;
};

export default function CachedImage({ uri, fallbackSource, ...props }: CachedImageProps) {
  if (!uri && fallbackSource) return <Image {...props} source={fallbackSource} />;
  if (!uri) return <Image {...props} source={fallbackSource ?? { uri: '' }} />;
  return <Image {...props} source={{ uri }} />;
}
