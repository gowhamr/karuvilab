"use client";

import dynamic from 'next/dynamic';
import { ToolSkeleton } from '@/components/ui/ToolSkeleton';

const ImageCompressorClient = dynamic(() => import('@/src/features/image-compressor/components/ImageCompressorClient'), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function ImageCompressorClientWrapper() {
  return <ImageCompressorClient />;
}
